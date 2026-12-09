const mongoose = require("mongoose");

const knowledgeChunkSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeDocument", required: true, index: true },
    chunkText: { type: String, required: true },
    chunkIndex: { type: Number, required: true },
    keywords: [{ type: String }],
    metadata: {
      title: String,
      category: String,
      departmentId: mongoose.Schema.Types.ObjectId,
      sourceReference: String,
      language: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("KnowledgeChunk", knowledgeChunkSchema);
