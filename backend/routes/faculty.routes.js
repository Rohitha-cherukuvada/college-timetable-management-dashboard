const express     = require('express');
const Joi         = require('joi');
const mongoose    = require('mongoose');
const router      = express.Router();
const verifyAdmin = require('../middleware/auth.middleware');

const Faculty   = require('../models/Faculty');
const Subject   = require('../models/Subject');
const Timetable = require('../models/Timetable');

const facultySchema = Joi.object({
  name:       Joi.string().trim().min(2).max(100).required(),
  deptId:     Joi.string().required(),
  maxPerDay:  Joi.number().integer().min(1).max(8).default(4),
  maxPerWeek: Joi.number().integer().min(1).max(40).default(20)
});

function isValidId(id) { return mongoose.Types.ObjectId.isValid(id); }

// GET all faculties
router.get('/', verifyAdmin, async (req, res, next) => {
  try {
    const faculties = await Faculty.find().sort({ name: 1 });
    res.json(faculties);
  } catch (err) { next(err); }
});

// POST create faculty
router.post('/', verifyAdmin, async (req, res, next) => {
  try {
    const { error, value } = facultySchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });
    if (!isValidId(value.deptId)) return res.status(400).json({ message: 'Invalid department ID' });

    const faculty = await Faculty.create({
      name:       value.name,
      deptId:     value.deptId,
      maxPerDay:  value.maxPerDay,
      maxPerWeek: value.maxPerWeek
    });
    res.status(201).json(faculty);
  } catch (err) { next(err); }
});

// PUT update faculty
router.put('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const { error, value } = facultySchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const updated = await Faculty.findByIdAndUpdate(
      req.params.id,
      {
        name:       value.name,
        deptId:     value.deptId,
        maxPerDay:  value.maxPerDay,
        maxPerWeek: value.maxPerWeek
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Faculty not found' });
    res.json(updated);
  } catch (err) { next(err); }
});

// DELETE faculty — nulls out timetable cells and subject references
router.delete('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const facultyId = req.params.id;

    await Subject.updateMany({ facId: facultyId }, { $unset: { facId: '' } });

    const timetables = await Timetable.find();
    for (const tt of timetables) {
      let modified = false;
      for (let r = 0; r < tt.grid.length; r++) {
        for (let c = 0; c < tt.grid[r].length; c++) {
          const cell = tt.grid[r][c];
          if (cell && String(cell.facultyId) === String(facultyId)) {
            tt.grid[r][c] = null;
            modified = true;
          }
        }
      }
      if (modified) await tt.save();
    }

    await Faculty.findByIdAndDelete(facultyId);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
