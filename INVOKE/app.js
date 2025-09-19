// import dotenv from 'dotenv'
// dotenv.config();
// import Groq from "groq-sdk";
// const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// async function main() {
//   const completion =  await groq.chat.completions.create({
//         model:"llama-3.3-70b-versatile",
//         messages:[
//             { 
//                 role:"system",
//                 content:"You are Jarvis,a smart personal assitant. Be Always Polite"
//             },
//             {
//                 role:"user",
//                 content:"who are you ?",
//             }
//         ]
//     })
//     console.log(completion.choices[0].message.content);
// }
// main();





// import dotenv from 'dotenv'
// dotenv.config();
// import Groq from "groq-sdk";
// const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// async function main() {
//   const completion =  await groq.chat.completions.create({
//         temperature: 1,
//         // top_p:0.2, # either top_p  or temperature should be configured but not both.
//         /*
//         *1. item 1
//          2. item 2
//          3. item 3
//          ......
//          10. item 10
//         */
//         // stop:'11',
//         //stop:'ga' ,//negative(produced only ne,because this stopped returning output the stop word)
//         model:"llama-3.3-70b-versatile",
//         // max_completion_tokens:1000,
//         // frequency_penalty:1 ,
//         // presence_penalty:1 ,
//         response_format:{'type':'json_object'} ,
//         // max_tokens:''--> depreciated, now used as max_completion_tokens
//         messages:[
//             { 
//                 role:"system",
//                 content:`You are an interview grader assistant. Your task is to generate candidate score.Output must be following JSON Structure:
//                 {
//                     "confidence":number(1-10 scale),
//                     "accuracy":number(1-10 scale),
//                     "pass":boolean (true or false),
//                 }
//                 The response must:
//                     1.Include ALL Fields shown above
//                     2.Use only the exact field names shown
//                     3. Follow the exact data types specified
//                     4. Contain ONLY the JSON object and nothing else.
 
//                 `
//             },
//             {
//                 role:"user",
//                 content:`Q: what does === do in JavaScript?
//                     A: it checks strict equality-both value and type must match.

//                     Q:How do you create a promise that resolves after 1 second?
//                     A: const p = new Promise(r=>setTimeout(r,1000)); 

//                     Q: what is hoisting ?
//                     A: javaScript moves declarations(but not initializations) to the top of their scope before code runs.

//                     Q:why use let instead of var?
//                     A:let is block-scoped, avoiding the function-scope quirks and re-declaration issues of var.
//                 `,
//             }
//         ]
//     })
//     console.log(completion.choices[0].message.content);
// }
// main();


// json _schema produces the structure output but its not supported in groq model
//example -- how the json_schema is being used

// import dotenv from "dotenv";
// dotenv.config();
// import Groq from "groq-sdk";

// const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// async function main() {
//   const completion = await groq.chat.completions.create({
//     temperature: 1,
//     response_format: {
//       type: "json_schema",
//       json_schema: {
//         name: "candidate_score",
//         schema: {
//           type: "object",
//           properties: {
//             confidence: { type: "number" },
//             accuracy: { type: "number" },
//             pass: { type: "boolean" }
//           },
//           required: ["confidence", "accuracy", "pass"],
//           additionalProperties: false
//         }
//       }
//     },
//     model: "llama-3.3-70b-versatile",
//     messages: [
//       {
//         role: "system",
//         content: `You are an interview grader assistant. Your task is to generate candidate score.`
//       },
//       {
//         role: "user",
//         content: `Q: what does === do in JavaScript?
//           A: it checks strict equality-both value and type must match.

//           Q: How do you create a promise that resolves after 1 second?
//           A: const p = new Promise(r=>setTimeout(r,1000)); 

//           Q: what is hoisting ?
//           A: javaScript moves declarations(but not initializations) to the top of their scope before code runs.

//           Q: why use let instead of var?
//           A: let is block-scoped, avoiding the function-scope quirks and re-declaration issues of var.`
//       }
//     ]
//   });

//   console.log(completion.choices[0].message.content);
// }

// main();




/* TOOOL CALLING  */

