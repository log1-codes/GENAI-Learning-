import readline from "node:readline/promises";
import Groq from "groq-sdk";
import dotenv from "dotenv";
import { vectorStore } from "./prepare.js";

dotenv.config();

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export async function chat() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  while (true) {
    const question = await rl.question("YOU: ");
    if (question === "/bye") {
      break;
    }

    // retrieval
    const relevantChunks = await vectorStore.similaritySearch(question, 3);
    const context = relevantChunks
      .map((chunk) => chunk.pageContent)
      .join("\n\n");

    const SYSTEM_PROMPT = `
      You are an assistant for question-answering tasks. 
      Use the following retrieved context to answer the question. 
      If you don't know the answer, say "I don't know". 
      NEVER make up answers by yourself.
    `;

    const userQuery = `Question: ${question}
Relevant Context: ${context}
Answer:
    `;

    const completions = await groq.chat.completions.create({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userQuery },
      ],
      model: "llama-3.3-70b-versatile",
    });

    console.log(`Assistant: ${completions.choices[0].message.content}`);
  }

  rl.close();
}

chat();
