import Groq from "groq-sdk";
import dotenv from 'dotenv';
import { tavily } from "@tavily/core";
import NodeCache from "node-cache";
dotenv.config();

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});
const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

// Cache with 24-hour TTL and periodic cleanup
const cache = new NodeCache({ 
    stdTTL: 60 * 60 * 24, // 24 hours
    checkperiod: 60 * 60, // Check for expired keys every hour
    useClones: false // Better performance for large objects
});

// Rate limiting cache for search operations
const searchCache = new NodeCache({ 
    stdTTL: 60 * 5, // 5 minutes
    checkperiod: 60 // Check every minute
});

// Track search attempts per thread to prevent loops
const searchAttempts = new NodeCache({
    stdTTL: 60 * 10, // Reset after 10 minutes
    checkperiod: 60
});

const MAX_SEARCHES_PER_CONVERSATION = 3; // Limit searches per conversation turn
const SEARCH_COOLDOWN_SECONDS = 30; // Minimum time between searches for same query

function parseTextFunctionCall(content) {
    let functionMatch = content.match(/<function=(\w+)\s*\(([\s\S]+?)\)<\/function>/);

    if (!functionMatch) {
        functionMatch = content.match(/<function=(\w+)\s+([\s\S]+?)<\/function>/);
    }

    if (!functionMatch) {
        functionMatch = content.match(/<function=(\w+)\s*(\{[\s\S]+?\})<\/function>/);
    }

    if (functionMatch) {
        const functionName = functionMatch[1];
        const paramsString = functionMatch[2];

        try {
            const params = JSON.parse(paramsString);
            return { functionName, params };
        } catch (e) {
            return null;
        }
    }

    return null;
}

// Helper function to check if search is allowed
function canPerformSearch(threadId, query) {
    if (!threadId) return true;

    // Check search attempts for this conversation
    const attempts = searchAttempts.get(threadId) || 0;
    if (attempts >= MAX_SEARCHES_PER_CONVERSATION) {
        // console.log(`Search limit reached for thread ${threadId}`);
        return false;
    }

    // Check cooldown for similar queries
    const queryKey = `${threadId}_${query.toLowerCase().replace(/\s+/g, '_')}`;
    const lastSearch = searchCache.get(queryKey);
    if (lastSearch) {
        // console.log(`Search cooldown active for query: ${query}`);
        return false;
    }

    return true;
}

// Helper function to record search attempt
function recordSearchAttempt(threadId, query) {
    if (!threadId) return;

    // Increment search attempts for this thread
    const currentAttempts = searchAttempts.get(threadId) || 0;
    searchAttempts.set(threadId, currentAttempts + 1);

    // Set cooldown for this specific query
    const queryKey = `${threadId}_${query.toLowerCase().replace(/\s+/g, '_')}`;
    searchCache.set(queryKey, Date.now());
}

// Helper function to get conversation history
function getConversationHistory(threadId) {
    if (!threadId) {
        console.warn('No threadId provided, using fresh conversation');
        return [];
    }
    
    const cached = cache.get(threadId);
    if (cached && Array.isArray(cached)) {
        return cached;
    }
    
    return [];
}

// Helper function to save conversation history
function saveConversationHistory(threadId, messages) {
    if (!threadId) {
        // console.warn('No threadId provided, cannot save conversation history');
        return;
    }
    
    // Keep only the last 50 messages to prevent memory issues
    const trimmedMessages = messages.slice(-50);
    cache.set(threadId, trimmedMessages);
    
    // console.log(`Saved conversation history for thread ${threadId}. Messages: ${trimmedMessages.length}`);
}

// Helper function to create base system message with search guidelines
function createSystemMessage() {
    return {
        role: "system",
        content: `You are a smart personal assistant.
If you know the answer to a question, answer it directly in plain english.
If the answer requires real-time, local, or up-to-date information, or if you don't know the answer, use the available tools to find it.

IMPORTANT SEARCH GUIDELINES:
- Only use webSearch when absolutely necessary for current/unknown information
- If a search doesn't yield good results, provide the best answer you can with available information
- Do not perform multiple searches for the same query in one conversation
- If search results are limited, acknowledge this and provide what information is available

You have access to the following tools:
webSearch(query:string): Use this to search the internet for current or unknown information.

Example:
Q: What is capital of France?
A: The capital of France is Paris.

Q: What is the weather in Mumbai right now?
A: (use the search tool to get the latest weather information)

Q: Tell me the latest IT news.
A: (use the search tool to get the latest IT news)

Current date and time: ${new Date().toUTCString()}`
    };
}

export async function generate(userMessage, threadId) {
    try {
        // Reset search attempts for new conversation turn
        if (threadId) {
            searchAttempts.del(threadId);
        }

        // Get existing conversation history or start fresh
        let messages = getConversationHistory(threadId);
        
        // If no history exists, add system message
        if (messages.length === 0) {
            messages.push(createSystemMessage());
        }
        
        // Add the new user message
        messages.push({
            role: "user",
            content: userMessage
        });

        const completions = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            temperature: 0,
            messages: messages,
            tools: [
                {
                    "type": "function",
                    "function": {
                        "name": "webSearch",
                        "description": "Search the latest information and realTime data on the internet. Use sparingly and only for current/unknown information.",
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "query": {
                                    "type": "string",
                                    "description": "The search query to perform search on."
                                }
                            },
                            "required": ["query"]
                        }
                    }
                }
            ],
            tool_choice: 'auto'
        });

        const assistantMessage = completions.choices[0].message;
        const toolCalls = assistantMessage.tool_calls;

        let finalResponse;

        if (toolCalls && toolCalls.length > 0) {
            finalResponse = await handleProperToolCalls(messages, toolCalls, assistantMessage, threadId);
        } else if (assistantMessage.content && assistantMessage.content.includes('<function=')) {
            finalResponse = await handleTextBasedFunctionCalls(messages, assistantMessage, threadId);
        } else {
            // Add assistant message to conversation history
            messages.push(assistantMessage);
            finalResponse = assistantMessage.content;
        }

        // Save updated conversation history
        saveConversationHistory(threadId, messages);
        
        return finalResponse;

    } catch (error) {
        console.error('Error in generate function:', error.message);
        return `I apologize, but I encountered an error: ${error.message}. Please try again.`;
    }
}

async function handleProperToolCalls(messages, toolCalls, assistantMessage, threadId) {
    try {
        messages.push(assistantMessage);

        for (const tool of toolCalls) {
            const functionName = tool.function.name;
            const functionParams = tool.function.arguments;

            if (functionName === 'webSearch') {
                try {
                    const parsedParams = JSON.parse(functionParams);
                    const query = parsedParams.query;

                    // Check if search is allowed
                    if (!canPerformSearch(threadId, query)) {
                        messages.push({
                            role: "tool",
                            tool_call_id: tool.id,
                            name: functionName,
                            content: JSON.stringify({
                                query: query,
                                results: "Search limit reached or too many similar searches. Please provide an answer based on your existing knowledge.",
                                source: "Rate Limited",
                                timestamp: new Date().toISOString()
                            })
                        });
                        continue;
                    }

                    // Record search attempt
                    recordSearchAttempt(threadId, query);

                    // Perform search
                    const toolResult = await webSearch(parsedParams);

                    messages.push({
                        role: "tool",
                        tool_call_id: tool.id,
                        name: functionName,
                        content: JSON.stringify(toolResult)
                    });

                } catch (parseError) {
                    console.error('Error parsing tool parameters:', parseError);
                    messages.push({
                        role: "tool",
                        tool_call_id: tool.id,
                        name: functionName,
                        content: JSON.stringify({
                            error: "Could not parse function parameters",
                            timestamp: new Date().toISOString()
                        })
                    });
                }
            }
        }

        const finalResponse = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            temperature: 0,
            messages: messages,
            tools: [
                {
                    "type": "function",
                    "function": {
                        "name": "webSearch",
                        "description": "Search the latest information and realTime data on the internet. Use sparingly and only for current/unknown information.",
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "query": {
                                    "type": "string",
                                    "description": "The search query to perform search on."
                                }
                            },
                            "required": ["query"]
                        }
                    }
                }
            ]
        });

        const finalMessage = finalResponse.choices[0].message;
        messages.push(finalMessage);

        return finalMessage.content;

    } catch (error) {
        console.error('Error in handleProperToolCalls:', error);
        return "I encountered an error while processing your request. Please try again.";
    }
}

async function handleTextBasedFunctionCalls(messages, assistantMessage, threadId) {
    try {
        messages.push(assistantMessage);

        const functionCall = parseTextFunctionCall(assistantMessage.content);

        if (functionCall && functionCall.functionName === 'webSearch') {
            const query = functionCall.params.query;

            // Check if search is allowed
            if (!canPerformSearch(threadId, query)) {
                messages.push({
                    role: "system",
                    content: `Search limit reached for "${query}". Please provide an answer based on your existing knowledge.`
                });

                messages.push({
                    role: "user",
                    content: "Based on your knowledge, please provide the best answer you can to my original question."
                });
            } else {
                // Record search attempt
                recordSearchAttempt(threadId, query);

                // Perform search
                const toolResult = await webSearch(functionCall.params);

                messages.push({
                    role: "system",
                    content: `Search results for "${query}": ${JSON.stringify(toolResult)}`
                });

                messages.push({
                    role: "user",
                    content: "Based on the search results above, please provide a complete answer to my original question."
                });
            }

            const finalResponse = await groq.chat.completions.create({
                model: "llama-3.3-70b-versatile",
                temperature: 0,
                messages: messages
            });

            const finalMessage = finalResponse.choices[0].message;
            messages.push(finalMessage);

            return finalMessage.content;
        } else {
            return assistantMessage.content;
        }

    } catch (error) {
        console.error('Error in handleTextBasedFunctionCalls:', error);
        return "I encountered an error while processing your request. Please try again.";
    }
}

async function webSearch({ query }) {
    try {
        // console.log(`Performing web search for: ${query}`);
        
        // Add timeout to prevent hanging
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Search timeout')), 30000)
        );

        const searchPromise = tvly.search(query, {
            max_results: 5, // Limit results to prevent overwhelming response
            search_depth: "basic" // Use basic search to be faster
        });

        const response = await Promise.race([searchPromise, timeoutPromise]);
        
        if (!response.results || response.results.length === 0) {
            throw new Error('No search results found');
        }

        const searchContent = response.results
            .slice(0, 3) // Limit to top 3 results
            .map(result => `${result.title}: ${result.content}`)
            .join('\n\n');

        return {
            query: query,
            results: searchContent,
            source: "Tavily Search",
            resultCount: response.results.length,
            timestamp: new Date().toISOString()
        };

    } catch (error) {
        console.error('Web search failed:', error.message);
        
        return {
            query: query,
            results: `I apologize, but I'm unable to search the web right now (${error.message}). Please try asking me something I might know from my training data, or try again later.`,
            source: "Search Failed",
            error: error.message,
            timestamp: new Date().toISOString()
        };
    }
}

// Utility functions
export function getCacheStats() {
    const stats = cache.getStats();
    const keys = cache.keys();
    
    return {
        ...stats,
        activeThreads: keys.length,
        threadIds: keys,
        searchAttempts: searchAttempts.getStats(),
        searchCache: searchCache.getStats()
    };
}

export function clearThreadHistory(threadId) {
    if (threadId) {
        cache.del(threadId);
        searchAttempts.del(threadId);
        // console.log(`Cleared history for thread: ${threadId}`);
        return true;
    }
    return false;
}

export function clearAllHistory() {
    cache.flushAll();
    searchAttempts.flushAll();
    searchCache.flushAll();
    // console.log('Cleared all conversation history and search caches');
}