# RAG and LLM Assistant Design
## Retrieval Augmented Generation
Retrieval Augmented Generation grounds a large language model in trusted documents. Documents about CPCB standards, parameters and treatment are split into overlapping chunks, converted to TF-IDF or embedding vectors, and stored in an index. When a user asks a question, the most similar chunks are retrieved and passed as context to the LLM, which answers with citations instead of hallucinating.
## Why RAG for Namami Gange
Citizens ask questions like is the water safe for bathing in Varanasi today. The system combines live station facts and forecasts with retrieved knowledge about bathing standards, then explains the answer in simple language with sources. Hybrid retrieval combining TF-IDF cosine similarity with exact keyword matching works well for parameter names, city names and numeric thresholds.
