const asyncHandler = require("./asyncHandler");

// Builds list / get / create / update / delete handlers for a Mongoose model
module.exports = (Model, populate = "") => ({
  list: asyncHandler(async (req, res) => res.json(await Model.find().populate(populate).sort({ createdAt: -1 }))),
  get: asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id).populate(populate);
    if (!doc) return res.status(404).json({ message: "Not found" });
    res.json(doc);
  }),
  create: asyncHandler(async (req, res) => res.status(201).json(await Model.create(req.body))),
  update: asyncHandler(async (req, res) => {
    const doc = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ message: "Not found" });
    res.json(doc);
  }),
  remove: asyncHandler(async (req, res) => {
    await Model.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  }),
});
