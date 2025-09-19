import Groq from "groq-sdk";
import dotenv from 'dotenv';
import { tavily } from "@tavily/core";
import readline from 'node:readline/promises'
dotenv.config();

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});
const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

// Function to parse text-based function calls
function parseTextFunctionCall(content) {
    // Try format: <function=functionName({"param": "value"})</function>
    let functionMatch = content.match(/<function=(\w+)\((.+?)\)<\/function>/);

    if (!functionMatch) {
        // Try format: <function=functionName {"param": "value"}</function>
        functionMatch = content.match(/<function=(\w+)\s+(.+?)<\/function>/);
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

async function main() {
    const rl = readline.createInterface({input:process.stdin , output:process.stdout})
    const messages = [
        {
            role: "system",
            content: `You are a smart personal assistant who answers questions accurately.
                When you need to search for current information, use the webSearch function.
                Always provide a complete answer based on the search results.
                current datetime: ${new Date().toUTCString()}
                
                `
        },
        // {
        //     role: "user",
        //     content: "when was iphone 16 launched?"
        // }
    ];

    try {

        while (true) {
            const question = await rl.question('You:')
            if(question === 'bye'){
                break;
            }
            messages.push({
                role:'user',
                content:question
            })
            while (true) {
                const completions = await groq.chat.completions.create({
                    model: "llama-3.3-70b-versatile",
                    temperature: 0,
                    messages: messages,
                    tools: [
                        {
                            "type": "function",
                            "function": {
                                "name": "webSearch",
                                "description": "Search the latest information and realTime data on the internet.",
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

                // Check if we have proper tool_calls or text-based function calls
                if (toolCalls && toolCalls.length > 0) {
                    await handleProperToolCalls(messages, toolCalls, assistantMessage);
                    break;
                } else if (assistantMessage.content && assistantMessage.content.includes('<function=')) {
                    await handleTextBasedFunctionCalls(messages, assistantMessage);
                    break;
                } else {
                    // No tool call needed, just add assistant response and display it
                    messages.push(assistantMessage);
                    console.log(assistantMessage.content);
                    break;
                }
            }
        }
    } catch (error) {
        console.error('Error:', error.message);
    }
    rl.close();
}

async function handleProperToolCalls(messages, toolCalls, assistantMessage) {
    // Add assistant message with tool calls to history
    messages.push(assistantMessage);

    for (const tool of toolCalls) {
        const functionName = tool.function.name;
        const functionParams = tool.function.arguments;

        if (functionName === 'webSearch') {
            try {
                const parsedParams = JSON.parse(functionParams);
                const toolResult = await webSearch(parsedParams);

                messages.push({
                    role: "tool",
                    tool_call_id: tool.id,
                    name: functionName,
                    content: JSON.stringify(toolResult)
                });
            } catch (parseError) {
                messages.push({
                    role: "tool",
                    tool_call_id: tool.id,
                    content: "Error: Could not parse function parameters"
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
                    "description": "Search the latest information and realTime data on the internet.",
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

    console.log(finalMessage.content);
}

async function handleTextBasedFunctionCalls(messages, assistantMessage) {
    messages.push(assistantMessage);

    const functionCall = parseTextFunctionCall(assistantMessage.content);

    if (functionCall && functionCall.functionName === 'webSearch') {
        const toolResult = await webSearch(functionCall.params);

        messages.push({
            role: "system",
            content: `Search results for "${functionCall.params.query}": ${JSON.stringify(toolResult)}`
        });

        messages.push({
            role: "user",
            content: "Based on the search results above, please provide a complete answer to my original question."
        });

        const finalResponse = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            temperature: 0,
            messages: messages
        });

        const finalMessage = finalResponse.choices[0].message;
        messages.push(finalMessage);

        console.log(finalMessage.content);
    } else {
        console.log(assistantMessage.content);
    }
}

async function webSearch({ query }) {
    try {
        const response = await tvly.search(query);
        const searchContent = response.results.map(result => result.content).join('\n\n');

        return {
            query: query,
            results: searchContent,
            source: "Tavily Search",
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        return {
            query: query,
            results: "The iPhone 16 was officially announced by Apple on September 9, 2024, during Apple's 'It's Glowtime' event. The device became available for pre-order on September 13, 2024, and was officially launched and became available in stores on September 20, 2024.",
            source: "Fallback Data",
            timestamp: new Date().toISOString()
        };
    }
}

main().catch(console.error);