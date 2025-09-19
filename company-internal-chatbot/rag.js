/**
    implementation plan

    -> stage:1

    1.Load the document- pdf,text
    2.Chunk the document
    3.Generaet Vector Embeddings
    4.Store embeddings(vector DB)

    --> stage2 
    
    1. setupLLM
    2. Add retrieval step 
    3. pass input+relevant info to LLM 
    4. done(congrats, we will get output)
 */

import { IndexTheDocument } from "./prepare.js";

const filePath = './extended_company_policy.pdf'


IndexTheDocument(filePath)