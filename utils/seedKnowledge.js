// Seeds initial approved campus knowledge documents for the AI Assistant: npm run seed:knowledge
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");
const KnowledgeDocument = require("../models/KnowledgeDocument");
const { reindexDocument } = require("../services/retrievalService");

const INITIAL_DOCS = [
  {
    title: "কলেজ অফিস সময় ও যোগাযোগের তথ্য (Office Hours & Contact)",
    category: "General",
    language: "both",
    sourceType: "handbook",
    sourceReference: "Campus Handbook Section 1.1",
    tags: ["office", "time", "contact", "অফিস", "সময়", "যোগাযোগ"],
    content:
      "স্মার্ট ক্যাম্পাস অফিস শনিবার থেকে বৃহস্পতিবার সকাল ৯:০০টা থেকে বিকাল ৪:০০টা পর্যন্ত খোলা থাকে। শুক্রবার ও সরকারি ছুটির দিনে অফিস বন্ধ থাকে। জরুরি প্রয়োজনে অ্যাডমিন অফিসে সরাসরি বা পোর্টালের Complaint মডিউলের মাধ্যমে যোগাযোগ করা যাবে।",
  },
  {
    title: "ভর্তি প্রক্রিয়া ও প্রয়োজনীয় কাগজপত্র (Admission Policy)",
    category: "Admission",
    language: "both",
    sourceType: "policy",
    sourceReference: "Admission Notice 2026",
    tags: ["admission", "ভর্তি", "কাগজপত্র", "documents"],
    content:
      "ভর্তির জন্য এসএসসি বা সমমানের মূল নম্বরপত্র, প্রশংসাপত্র, ২ কপি পাসপোর্ট সাইজের ছবি এবং অভিভাবকের জাতীয় পরিচয়পত্রের ফটোকপি জমা দিতে হয়। ভর্তি নিশ্চিত হলে অ্যাডমিন প্যানেল থেকে শিক্ষার্থীর রোল নম্বর ও পোর্টাল লগইন একাউন্ট তৈরি করে দেওয়া হয়।",
  },
  {
    title: "উপস্থিতি বা Attendance নীতিমালা (75% Rule)",
    category: "Attendance & Routine",
    language: "both",
    sourceType: "policy",
    sourceReference: "Academic Regulation 3.2",
    tags: ["attendance", "অ্যাটেনডেন্স", "উপস্থিতি", "হাজিরা", "৭৫%"],
    content:
      "ফাইনাল পরীক্ষায় অংশগ্রহণের জন্য প্রতিটি শিক্ষার্থীর ন্যূনতম ৭৫% ক্লাস উপস্থিতি (Attendance) থাকা বাধ্যতামূলক। ৭৫%-এর কম উপস্থিতি থাকলে শিক্ষার্থীর ড্যাশবোর্ডে লাল সতর্কতা দেখায় এবং বিভাগীয় প্রধানের অনুমতি ছাড়া পরীক্ষায় বসা যাবে না।",
  },
  {
    title: "পরীক্ষার ফলাফল ও CGPA হিসাবের নিয়ম (UGC Grading Scale)",
    category: "Exam & Result",
    language: "both",
    sourceType: "policy",
    sourceReference: "UGC Bangladesh Grading Policy",
    tags: ["result", "cgpa", "gpa", "marks", "grade", "পরীক্ষা", "ফলাফল", "রেজাল্ট"],
    content:
      "ফলাফল UGC বাংলাদেশ গ্রেডিং স্কেলে হিসাব করা হয়: ৮০+ নম্বর A+ (4.00), ৭৫-৭৯ A (3.75), ৭০-৭৪ A- (3.50), ৬৫-৬৯ B+ (3.25), ৬০-৬৪ B (3.00), ৫৫-৫৯ B- (2.75), ৫০-৫৪ C+ (2.50), ৪৫-৪৯ C (2.25), ৪০-৪৪ D (2.00) এবং ৪০-এর নিচে F (0.00)। CGPA হিসাব করা হয় Final পরীক্ষার GPA-কে কোর্সের credit দিয়ে গুণ করে মোট credit দিয়ে ভাগ করে।",
  },
  {
    title: "ক্লাস রুটিন দেখার নিয়ম (Class Routine Access)",
    category: "Attendance & Routine",
    language: "both",
    sourceType: "faq",
    sourceReference: "Portal User Guide 2.1",
    tags: ["routine", "class", "schedule", "রুটিন", "ক্লাস"],
    content:
      "শিক্ষার্থীরা লগইন করে বাম পাশের মেনু থেকে 'Routine' পেজে গিয়ে নিজের বিভাগ ও সেমিস্টার অনুযায়ী প্রতিদিনের ক্লাস রুটিন, সময় ও রুম নম্বর দেখতে পারবে। শিক্ষকরা 'Routine' পেজে নিজেদের নির্ধারিত ক্লাসের তালিকা দেখতে পারবেন।",
  },
  {
    title: "নোটিশ বোর্ড ও জরুরি ঘোষণা (Notices & Announcements)",
    category: "Notice & Calendar",
    language: "both",
    sourceType: "faq",
    sourceReference: "Portal User Guide 2.4",
    tags: ["notice", "announcement", "নোটিশ", "ঘোষণা"],
    content:
      "সব অফিশিয়াল নোটিশ ড্যাশবোর্ড এবং 'Notices' পেজে পাওয়া যাবে। Admin এবং Teacher-রা শিক্ষার্থী, শিক্ষক বা সবার জন্য আলাদা audience নির্ধারণ করে নোটিশ প্রকাশ করতে পারেন।",
  },
  {
    title: "বিভাগ ও কোর্স কাঠামো (Departments & Courses)",
    category: "Department & Course",
    language: "both",
    sourceType: "handbook",
    sourceReference: "Academic Catalog 2026",
    tags: ["department", "course", "credit", "বিভাগ", "কোর্স", "সেমিস্টার"],
    content:
      "প্রতিটি বিভাগ (যেমন CSE, EEE) নির্দিষ্ট কোর্স ও ক্রেডিট কাঠামো অনুসরণ করে। একজন শিক্ষার্থী সাধারণত ১ থেকে ৮ বা ১২ সেমিস্টার পর্যন্ত অধ্যয়ন করে। প্রতিটি কোর্সের জন্য একজন নির্দিষ্ট শিক্ষক ও ক্রেডিট নির্ধারিত থাকে।",
  },
  {
    title: "লাইব্রেরি ব্যবহারের নিয়ম (Library Rules)",
    category: "Rules & Policy",
    language: "both",
    sourceType: "policy",
    sourceReference: "Library Guideline 1.0",
    tags: ["library", "book", "লাইব্রেরি", "বই"],
    content:
      "শিক্ষার্থীরা কলেজ আইডি কার্ড দেখিয়ে লাইব্রেরি থেকে একসাথে সর্বোচ্চ ২টি বই ৭ দিনের জন্য নিতে পারবে। লাইব্রেরির ভেতরে নীরবতা বজায় রাখা বাধ্যতামূলক। বই হারিয়ে গেলে বা ক্ষতিগ্রস্ত হলে জরিমানা প্রযোজ্য হবে।",
  },
  {
    title: "টিউশন ফি ও একাউন্টস সংক্রান্ত তথ্য (Accounts & Fees)",
    category: "General",
    language: "both",
    sourceType: "faq",
    sourceReference: "Accounts Office Circular",
    tags: ["fee", "accounts", "payment", "বেতন", "ফি", "একাউন্টস"],
    content:
      "সেমিস্টার ফি ও পরীক্ষার ফি প্রতি সেমিস্টারের নির্ধারিত তারিখের মধ্যে Accounts অফিসে জমা দিয়ে রসিদ সংগ্রহ করতে হবে। ফি-সংক্রান্ত কোনো সমস্যা থাকলে Smart Complaint পোর্টালের 'Accounts' ক্যাটাগরিতে অভিযোগ করা যাবে।",
  },
  {
    title: "স্মার্ট অভিযোগ দাখিল ও টিকিট ট্র্যাকিং নিয়ম (Smart Complaint Guide)",
    category: "FAQ",
    language: "both",
    sourceType: "faq",
    sourceReference: "Helpdesk SOP",
    tags: ["complaint", "ticket", "অভিযোগ", "টিকিট", "সমাধান"],
    content:
      "ক্যাম্পাসের ক্লাসরুম, ল্যাব, নেটওয়ার্ক, লাইব্রেরি, পরিচ্ছন্নতা বা যেকোনো সমস্যায় শিক্ষার্থী ও শিক্ষকরা 'Complaints' পেজ থেকে অভিযোগ জমা দিতে পারবেন। জমা দেওয়ার সাথে সাথে একটি ইউনিক Ticket Number তৈরি হবে, যার মাধ্যমে অভিযোগের বর্তমান অবস্থা (Submitted, Assigned, In Progress, Resolved, Closed) ট্র্যাক করা যাবে।",
  },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await KnowledgeDocument.syncIndexes();
  const admin = await User.findOne({ role: "admin" });
  if (!admin) {
    console.error("No admin user found. Please create an admin first.");
    await mongoose.disconnect();
    process.exit(1);
  }

  let created = 0;
  for (const item of INITIAL_DOCS) {
    const exists = await KnowledgeDocument.findOne({ title: item.title });
    if (exists) continue;
    const doc = await KnowledgeDocument.create({
      ...item,
      status: "approved",
      createdBy: admin._id,
      approvedBy: admin._id,
      approvedAt: new Date(),
      auditLogs: [{ action: "seeded_approved", by: admin._id, note: "Initial approved knowledge", version: 1 }],
    });
    await reindexDocument(doc);
    created++;
  }

  console.log(`Knowledge seed complete. Added ${created} new approved document(s).`);
  await mongoose.disconnect();
})();
