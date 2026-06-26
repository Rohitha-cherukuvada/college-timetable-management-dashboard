const express     = require('express');
const Joi         = require('joi');
const mongoose    = require('mongoose');
const router      = express.Router();
const verifyAdmin = require('../middleware/auth.middleware');

const Subject   = require('../models/Subject');
const Timetable = require('../models/Timetable');

const subjectSchema = Joi.object({
  name:           Joi.string().trim().min(2).max(100).required(),
  deptId:         Joi.string().required(),
  // Phase 3: facId can be from ANY department — no restriction
  facId:          Joi.string().allow('', null).optional(),
  isLab:          Joi.boolean().default(false),
  periodsPerWeek: Joi.number().integer().min(1).max(20).default(4)
});

function isValidId(id) { return mongoose.Types.ObjectId.isValid(id); }

router.get('/', verifyAdmin, async (req, res, next) => {
  try {
    const subjects = await Subject.find().sort({ name: 1 });
    res.json(subjects);
  } catch (err) { next(err); }
});

router.post('/', verifyAdmin, async (req, res, next) => {
  try {
    const { error, value } = subjectSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });
    if (!isValidId(value.deptId)) return res.status(400).json({ message: 'Invalid department ID' });
    if (value.facId && !isValidId(value.facId)) return res.status(400).json({ message: 'Invalid faculty ID' });

    const subject = await Subject.create({
      name:           value.name,
      deptId:         value.deptId,
      facId:          value.facId || null,
      isLab:          value.isLab,
      periodsPerWeek: value.periodsPerWeek
    });
    res.status(201).json(subject);
  } catch (err) { next(err); }
});

router.put('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const { error, value } = subjectSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const updated = await Subject.findByIdAndUpdate(
      req.params.id,
      {
        name:           value.name,
        deptId:         value.deptId,
        facId:          value.facId || null,
        isLab:          value.isLab,
        periodsPerWeek: value.periodsPerWeek
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Subject not found' });
    res.json(updated);
  } catch (err) { next(err); }
});

router.delete('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const subjectId = req.params.id;

    const timetables = await Timetable.find();
    for (const tt of timetables) {
      let modified = false;
      for (let r = 0; r < tt.grid.length; r++) {
        for (let c = 0; c < tt.grid[r].length; c++) {
          const cell = tt.grid[r][c];
          if (cell && String(cell.subjectId) === String(subjectId)) {
            tt.grid[r][c] = null;
            modified = true;
          }
        }
      }
      if (modified) await tt.save();
    }
    await Subject.findByIdAndDelete(subjectId);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
