const KnowledgeDocument = require("../models/KnowledgeDocument");
const KnowledgeChunk = require("../models/KnowledgeChunk");
const Notice = require("../models/Notice");

const STOPWORDS = new Set([
  "the", "is", "at", "which", "on", "a", "an", "and", "or", "for", "to", "in", "of", "by", "with", "how", "what",
  "when", "where", "can", "i", "my", "we", "you", "are", "this", "that", "from", "about", "please",
  "কি", "কী", "কেমন", "কখন", "কোথায়", "কত", "হয়", "হবে", "করে", "করা", "এবং", "ও", "বা", "এর", "জন্য", "থেকে",
  "আমি", "আমার", "আমাদের", "আপনি", "এই", "সেই", "টা", "টি", "গুলো", "বলেন", "জানান", "চাই", "পাবো", "পাওয়া", "যাবে",
]);

function tokenize(text) {
  const cleaned = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
  const raw = cleaned.split(/\s+/).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  return [...new Set(raw)];
}

function splitIntoChunks(text, maxLen = 700) {
  const clean = String(text || "").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const paragraphs = clean.split(/\n+/);
  const chunks = [];
  let current = "";
  for (const p of paragraphs) {
    if ((current + "\n" + p).trim().length <= maxLen) {
      current = (current ? current + "\n" : "") + p;
    } else {
      if (current) chunks.push(current);
      if (p.length <= maxLen) {
        current = p;
      } else {
        for (let i = 0; i < p.length; i += maxLen) {
          chunks.push(p.slice(i, i + maxLen));
        }
        current = "";
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function reindexDocument(doc) {
  await KnowledgeChunk.deleteMany({ documentId: doc._id });
  if (doc.status !== "approved") return 0;

  const chunks = splitIntoChunks(doc.content);
  const titleTokens = tokenize(doc.title);
  const tagTokens = (doc.tags || []).flatMap((t) => tokenize(t));

  const payload = chunks.map((chunkText, chunkIndex) => ({
    documentId: doc._id,
    chunkText,
    chunkIndex,
    keywords: [...new Set([...titleTokens, ...tagTokens, ...tokenize(chunkText)])].slice(0, 60),
    metadata: {
      title: doc.title,
      category: doc.category,
      departmentId: doc.departmentId || null,
      sourceReference: doc.sourceReference,
      language: doc.language,
    },
  }));

  if (payload.length) await KnowledgeChunk.insertMany(payload);
  return payload.length;
}

function isEffectiveNow(doc, now = new Date()) {
  if (doc.status !== "approved") return false;
  if (doc.effectiveFrom && new Date(doc.effectiveFrom) > now) return false;
  if (doc.effectiveTo && new Date(doc.effectiveTo) < now) return false;
  return true;
}

async function retrieveApprovedKnowledge(query, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const limit = options.limit || 4;
  const tokens = tokenize(query);

  const filter = {
    status: "approved",
    $and: [
      { $or: [{ effectiveFrom: null }, { effectiveFrom: { $lte: now } }] },
      { $or: [{ effectiveTo: null }, { effectiveTo: { $gte: now } }] },
    ],
  };

  if (options.departmentId) {
    filter.$and.push({ $or: [{ departmentId: null }, { departmentId: options.departmentId }] });
  }

  const docs = await KnowledgeDocument.find(filter).lean();

  let noticeDocs = [];
  if (options.includeNotices !== false && typeof Notice.find === "function") {
    const role = options.role || "student";
    const noticeFilter =
      role === "admin"
        ? {}
        : { audience: { $in: ["all", role === "teacher" ? "teachers" : "students"] } };
    try {
      const notices = await Notice.find(noticeFilter).sort({ createdAt: -1 }).limit(30).lean();
      noticeDocs = (notices || []).map((n) => ({
        _id: n._id,
        title: n.title,
        content: n.body,
        category: "Notice & Calendar",
        sourceType: "notice",
        sourceReference: `Notice Board (${n.audience || "all"})`,
        approvedAt: n.createdAt,
        tags: ["notice", n.audience || "all"],
      }));
    } catch {
      noticeDocs = [];
    }
  }

  const allDocs = [...docs, ...noticeDocs];
  if (!allDocs.length || !tokens.length) return [];

  const scored = allDocs
    .map((doc) => {
      const titleLower = (doc.title || "").toLowerCase();
      const contentLower = (doc.content || "").toLowerCase();
      const catLower = (doc.category || "").toLowerCase();
      const tagsLower = (doc.tags || []).join(" ").toLowerCase();

      let score = 0;
      for (const tok of tokens) {
        if (titleLower.includes(tok)) score += 4;
        if (tagsLower.includes(tok)) score += 3;
        if (catLower.includes(tok)) score += 2;
        if (contentLower.includes(tok)) score += 1.5;
      }

      if (options.departmentId && String(doc.departmentId) === String(options.departmentId)) {
        score += 1;
      }

      return { doc, score };
    })
    .filter((item) => item.score >= 1.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map((item) => item.doc);
}

module.exports = {
  tokenize,
  splitIntoChunks,
  reindexDocument,
  isEffectiveNow,
  retrieveApprovedKnowledge,
};
