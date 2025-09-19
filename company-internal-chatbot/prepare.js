import dotenv from "dotenv";
dotenv.config();
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { OpenAIEmbeddings } from "@langchain/openai";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { PineconeStore } from "@langchain/pinecone";
import { Pinecone as PineconeClient } from "@pinecone-database/pinecone";
// const embeddings = new OpenAIEmbeddings({
//   model: "text-embedding-3-small",
//   apiKey: process.env.OPENAI_API_KEY,
// });
const embeddings = new OpenAIEmbeddings({
  model: "text-embedding-3-small",
  // dimensions:512 or 1536 based on model
  // apiKey: process.env.OPENAI_API_KEY,
});

// this will also pick from .env file automatically

// const pinecone = new PineconeClient({apiKey: process.env.PINECONE_API_KEY});

const pinecone = new PineconeClient({
  apiKey: process.env.PINECONE_API_KEY,
});
// if the api key name is same , this library will automatically pick it from env file

const pineconeIndex = pinecone.Index(process.env.PINECONE_INDEX_NAME);

export const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
  pineconeIndex,
  maxConcurrency: 5,
});

export async function IndexTheDocument(filePath) {
  const loader = new PDFLoader(filePath, { splitPages: false });
  const doc = await loader.load();
  const textsplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 100,
  });
  const texts = await textsplitter.splitText(doc[0].pageContent);

  //   console.log(texts);
  const documents = texts.map((chunk) => {
    return {
      pageContent: chunk,
      metadata: doc[0].metadata,
    };
  });
  await vectorStore.addDocuments(documents);
  console.log(documents);
}
