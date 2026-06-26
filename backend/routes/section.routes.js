const express    = require('express');
const Joi        = require('joi');
const mongoose   = require('mongoose');
const router     = express.Router();
const verifyAdmin = require('../middleware/auth.middleware');

const Section   = require('../models/Section');
const Timetable = require('../models/Timetable');

const sectionSchema = Joi.object({
  name:   Joi.string().trim().min(1).max(50).required(),
  deptId: Joi.string().required()
});

function isValidId(id) { return mongoose.Types.ObjectId.isValid(id); }

router.get('/', verifyAdmin, async (req, res, next) => {
  try {
    const sections = await Section.find().sort({ name: 1 });
    res.json(sections);
  } catch (err) { next(err); }
});

router.post('/', verifyAdmin, async (req, res, next) => {
  try {
    const { error, value } = sectionSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });
    if (!isValidId(value.deptId)) return res.status(400).json({ message: 'Invalid department ID' });

    const section = await Section.create({ name: value.name, deptId: value.deptId });
    res.status(201).json(section);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Section name already exists in this department' });
    next(err);
  }
});

router.put('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const { error, value } = sectionSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const updated = await Section.findByIdAndUpdate(
      req.params.id, { name: value.name, deptId: value.deptId }, { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Section not found' });
    res.json(updated);
  } catch (err) { next(err); }
});

router.delete('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    await Timetable.deleteOne({ sectionId: req.params.id });
    await Section.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
