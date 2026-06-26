const express     = require('express');
const mongoose    = require('mongoose');
const router      = express.Router();
const verifyAdmin = require('../middleware/auth.middleware');

const Timetable = require('../models/Timetable');
const Subject   = require('../models/Subject');
const Faculty   = require('../models/Faculty');
const Section   = require('../models/Section');

function isValidId(id) { return mongoose.Types.ObjectId.isValid(id); }

// ── GET all timetables ─────────────────────────────────────────────
router.get('/', verifyAdmin, async (req, res, next) => {
  try {
    res.json(await Timetable.find());
  } catch (err) { next(err); }
});

// ── GET timetable for one section ──────────────────────────────────
router.get('/:sectionId', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.sectionId))
      return res.status(400).json({ message: 'Invalid section ID' });
    const tt = await Timetable.findOne({ sectionId: req.params.sectionId });
    res.json(tt || { grid: [] });
  } catch (err) { next(err); }
});

// ── PUT save timetable ─────────────────────────────────────────────
router.put('/:sectionId', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.sectionId))
      return res.status(400).json({ message: 'Invalid section ID' });
    const updated = await Timetable.findOneAndUpdate(
      { sectionId: req.params.sectionId },
      { sectionId: req.params.sectionId, grid: req.body },
      { upsert: true, new: true }
    );
    res.json(updated);
  } catch (err) { next(err); }
});

// ══════════════════════════════════════════════════════════════════
// POST /api/timetable/generate/:sectionId
// Auto-generate a timetable for a section using constraint solving.
//
// Section type is inferred from subjects:
//   theory-only → 4 theory periods/day
//   lab-only    → 2 lab slots/day  (each slot = 3 consecutive periods,
//                                    optionally parallel = 2 labs at once)
//   mixed       → 2 theory + 1 lab slot/day
//
// Parallel labs: two lab subjects can share the same 3-period slot.
// Both faculty must be free. Shown as a merged cell in the grid.
// ══════════════════════════════════════════════════════════════════
router.post('/generate/:sectionId', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.sectionId))
      return res.status(400).json({ message: 'Invalid section ID' });

    const sectionId = req.params.sectionId;
    const section   = await Section.findById(sectionId);
    if (!section) return res.status(404).json({ message: 'Section not found' });

    // All subjects for this department with an assigned faculty
    const deptSubjects = await Subject.find({ deptId: section.deptId, facId: { $ne: null } });
    if (!deptSubjects.length)
      return res.status(400).json({ message: 'No subjects with assigned faculty found for this department.' });

    const theorySubjects = deptSubjects.filter(s => !s.isLab);
    const labSubjects    = deptSubjects.filter(s => s.isLab);

    const hasTheory = theorySubjects.length > 0;
    const hasLab    = labSubjects.length    > 0;

    // Determine section type and daily slot budget
    let theoryPerDay = 0;
    let labSlotsPerDay = 0; // each slot = 3 consecutive periods (possibly parallel)
    if (hasTheory && hasLab) { theoryPerDay = 2; labSlotsPerDay = 1; }
    else if (hasLab)         { theoryPerDay = 0; labSlotsPerDay = 2; }
    else                     { theoryPerDay = 4; labSlotsPerDay = 0; }

    // All existing timetables (for cross-section faculty conflict checks)
    const allTimetables = await Timetable.find({ sectionId: { $ne: sectionId } });
    const otherGrids = {};
    allTimetables.forEach(tt => { otherGrids[String(tt.sectionId)] = tt.grid; });

    // Check if a faculty is free at (day, col) across OTHER sections
    function isFacultyFreeElsewhere(facultyId, day, col) {
      for (const grid of Object.values(otherGrids)) {
        const cell = grid?.[day]?.[col];
        if (!cell) continue;
        const fid = String(facultyId);
        // Cell may have one subject or a parallel pair
        if (Array.isArray(cell)) {
          if (cell.some(c => c && String(c.facultyId) === fid)) return false;
        } else {
          if (String(cell.facultyId) === fid) return false;
        }
      }
      return true;
    }

    // Check faculty free across all 3 periods of a lab slot in OTHER sections
    function isLabFacultyFreeElsewhere(facultyId, day, startCol) {
      for (let offset = 0; offset < 3; offset++) {
        if (!isFacultyFreeElsewhere(facultyId, day, startCol + offset)) return false;
      }
      return true;
    }

    // Shuffle array for randomised generation
    function shuffle(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    // 6 days × 8 periods, each cell is null | CellObject | [CellObject, CellObject]
    const DAYS    = 6;
    const PERIODS = 8;
    const grid    = Array.from({ length: DAYS }, () => Array(PERIODS).fill(null));

    // Track how many of each subject have been placed this week
    // We spread subjects as evenly as possible across the week
    const theoryUsed = {}; // subjectId → count placed
    const labUsed    = {}; // subjectId → count placed
    theorySubjects.forEach(s => { theoryUsed[s._id] = 0; });
    labSubjects.forEach(s    => { labUsed[s._id]    = 0; });

    // Faculty load tracking for this grid only: { facultyId → { day → {theory, lab} } }
    const facultyDayLoad = {};
    function getLoad(facId, day) {
      const fid = String(facId);
      if (!facultyDayLoad[fid]) facultyDayLoad[fid] = {};
      if (!facultyDayLoad[fid][day]) facultyDayLoad[fid][day] = { theory: 0, lab: 0 };
      return facultyDayLoad[fid][day];
    }

    // ── Place lab slots first (they need 3 consecutive free periods) ──
    for (let day = 0; day < DAYS; day++) {
      let labSlotsPlaced = 0;

      // Collect candidate lab subjects sorted by least-used first
      const labCandidates = shuffle([...labSubjects])
        .sort((a, b) => (labUsed[a._id] || 0) - (labUsed[b._id] || 0));

      for (let slotIdx = 0; slotIdx < labSlotsPerDay; slotIdx++) {
        // Try to place a parallel pair first, then single lab
        // Find valid starting columns (need 3 consecutive free periods)
        const validStarts = [];
        for (let col = 0; col <= PERIODS - 3; col++) {
          if (grid[day][col] === null && grid[day][col+1] === null && grid[day][col+2] === null) {
            validStarts.push(col);
          }
        }
        if (!validStarts.length) continue;

        // Try to place a PARALLEL pair (two labs at same slot)
        let placed = false;
        if (labCandidates.length >= 2) {
          for (const startCol of shuffle(validStarts)) {
            // Try every pair of lab subjects
            for (let i = 0; i < labCandidates.length && !placed; i++) {
              for (let j = i + 1; j < labCandidates.length && !placed; j++) {
                const labA = labCandidates[i];
                const labB = labCandidates[j];

                // Check faculty workload for the day
                const loadA = getLoad(labA.facId, day);
                const loadB = getLoad(labB.facId, day);

                // Each parallel pair counts as 1 lab slot for each faculty
                const maxLabForType = (hasTheory && hasLab) ? 1 : 2;
                if (loadA.lab >= maxLabForType) continue;
                if (loadB.lab >= maxLabForType) continue;
                if (String(labA.facId) === String(labB.facId)) continue; // same faculty can't do both

                // Check faculty free in other sections for all 3 periods
                if (!isLabFacultyFreeElsewhere(labA.facId, day, startCol)) continue;
                if (!isLabFacultyFreeElsewhere(labB.facId, day, startCol)) continue;

                // Place parallel pair
                const pairA = { subjectId: String(labA._id), facultyId: String(labA.facId), isLab: true, labPart: 1, parallel: true };
                const pairB = { subjectId: String(labB._id), facultyId: String(labB.facId), isLab: true, labPart: 1, parallel: true };

                for (let offset = 0; offset < 3; offset++) {
                  const partA = { ...pairA, labPart: offset + 1 };
                  const partB = { ...pairB, labPart: offset + 1 };
                  grid[day][startCol + offset] = [partA, partB]; // array = parallel labs
                }

                getLoad(labA.facId, day).lab++;
                getLoad(labB.facId, day).lab++;
                labUsed[labA._id] = (labUsed[labA._id] || 0) + 1;
                labUsed[labB._id] = (labUsed[labB._id] || 0) + 1;

                labCandidates.splice(j, 1);
                labCandidates.splice(i, 1);
                placed = true;
              }
            }
            if (placed) break;
          }
        }

        // Fall back to single lab if parallel not possible
        if (!placed && labCandidates.length >= 1) {
          for (const startCol of shuffle(validStarts)) {
            const lab = labCandidates[0];
            const load = getLoad(lab.facId, day);
            const maxLabForType = (hasTheory && hasLab) ? 1 : 2;
            if (load.lab >= maxLabForType) continue;
            if (!isLabFacultyFreeElsewhere(lab.facId, day, startCol)) continue;

            for (let offset = 0; offset < 3; offset++) {
              grid[day][startCol + offset] = {
                subjectId: String(lab._id),
                facultyId: String(lab.facId),
                isLab: true,
                labPart: offset + 1,
                labStart: offset === 0,
                parallel: false
              };
            }
            getLoad(lab.facId, day).lab++;
            labUsed[lab._id] = (labUsed[lab._id] || 0) + 1;
            labCandidates.shift();
            placed = true;
            break;
          }
        }

        labSlotsPlaced++;
      }
    }

    // ── Place theory periods in remaining free slots ───────────────
    for (let day = 0; day < DAYS; day++) {
      let theoryPlaced = 0;

      const theoryCandidates = shuffle([...theorySubjects])
        .sort((a, b) => (theoryUsed[a._id] || 0) - (theoryUsed[b._id] || 0));

      for (let col = 0; col < PERIODS && theoryPlaced < theoryPerDay; col++) {
        if (grid[day][col] !== null) continue; // already occupied

        let placed = false;
        for (let ci = 0; ci < theoryCandidates.length; ci++) {
          const sub  = theoryCandidates[ci];
          const load = getLoad(sub.facId, day);
          if (load.theory >= theoryPerDay) continue;
          if (!isFacultyFreeElsewhere(sub.facId, day, col)) continue;

          grid[day][col] = {
            subjectId: String(sub._id),
            facultyId: String(sub.facId),
            isLab:     false
          };

          getLoad(sub.facId, day).theory++;
          theoryUsed[sub._id] = (theoryUsed[sub._id] || 0) + 1;
          theoryCandidates.splice(ci, 1);
          theoryCandidates.push(sub); // rotate to back for next day
          theoryPlaced++;
          placed = true;
          break;
        }
        if (!placed) break;
      }
    }

    res.json({ grid, sectionType: hasTheory && hasLab ? 'mixed' : hasLab ? 'lab' : 'theory' });

  } catch (err) { next(err); }
});

module.exports = router;
