const mongoose = require("mongoose");

const CellSchema = new mongoose.Schema({
subjectId: {
type: mongoose.Schema.Types.ObjectId,
ref: "Subject",
required: true
},
facultyId: {
type: mongoose.Schema.Types.ObjectId,
ref: "Faculty",
required: true
}
}, { _id: false });

const TimetableSchema = new mongoose.Schema({
sectionId: {
type: mongoose.Schema.Types.ObjectId,
ref: "Section",
required: true,
unique: true
},
grid: {
type: [[CellSchema]],
required: true
}
}, { timestamps: true });

module.exports = mongoose.model("Timetable", TimetableSchema);