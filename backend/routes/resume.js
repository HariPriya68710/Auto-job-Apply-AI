/**
 * AutoApply AI — Resume Routes
 */

const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticate } = require('../middleware/auth');
const mlClient = require('../services/mlClient');

// Local file storage (no S3/MinIO needed)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads/resumes', req.user.id);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ts = Date.now();
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${ts}_${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.docx', '.doc'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only PDF and DOCX files allowed'));
  },
});

// POST /api/resume/upload
router.post('/upload', authenticate, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const { name, setDefault } = req.body;

    // Send to ML service for parsing
    const formData = new (require('form-data'))();
    formData.append('file', fs.createReadStream(req.file.path), req.file.originalname);

    const parsed = await mlClient.post('/parse-resume', formData, {
      headers: formData.getHeaders(),
    });

    const { raw_text, name: parsedName, email, phone, skills, github, linkedin } = parsed.data;

    // If setting as default, unset current default
    if (setDefault === 'true' || setDefault === true) {
      await req.prisma.resume.updateMany({
        where: { userId: req.user.id },
        data: { isDefault: false },
      });
    }

    // Check if first resume
    const count = await req.prisma.resume.count({ where: { userId: req.user.id } });

    const resume = await req.prisma.resume.create({
      data: {
        userId: req.user.id,
        name: name || req.file.originalname,
        filePath: req.file.path,
        rawText: raw_text,
        parsedData: JSON.stringify({ name: parsedName, email, phone, skills, github, linkedin }),
        isDefault: setDefault === 'true' || count === 0,
      },
    });

    res.status(201).json({
      id: resume.id,
      name: resume.name,
      isDefault: resume.isDefault,
      parsed: { name: parsedName, email, phone, skills, github, linkedin },
      preview: raw_text.substring(0, 300),
    });
  } catch (err) { next(err); }
});

// GET /api/resume — list all versions
router.get('/', authenticate, async (req, res, next) => {
  try {
    const resumes = await req.prisma.resume.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      resumes: resumes.map(r => ({
        ...r,
        parsedData: JSON.parse(r.parsedData),
      })),
    });
  } catch (err) { next(err); }
});

// DELETE /api/resume/:id
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const resume = await req.prisma.resume.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!resume) return res.status(404).json({ error: 'Resume not found' });
    if (resume.isDefault) return res.status(400).json({ error: 'Cannot delete default resume' });

    // Delete file from disk
    if (fs.existsSync(resume.filePath)) fs.unlinkSync(resume.filePath);
    await req.prisma.resume.delete({ where: { id: resume.id } });
    res.json({ deleted: true });
  } catch (err) { next(err); }
});

// PATCH /api/resume/:id/set-default
router.patch('/:id/set-default', authenticate, async (req, res, next) => {
  try {
    await req.prisma.resume.updateMany({ where: { userId: req.user.id }, data: { isDefault: false } });
    await req.prisma.resume.update({ where: { id: req.params.id }, data: { isDefault: true } });
    res.json({ updated: true });
  } catch (err) { next(err); }
});

// POST /api/resume/ats-score
router.post('/ats-score', authenticate, async (req, res, next) => {
  try {
    const { resumeId, jobDescription } = req.body;
    const resume = await req.prisma.resume.findFirst({
      where: { id: resumeId, userId: req.user.id },
    });
    if (!resume) return res.status(404).json({ error: 'Resume not found' });

    const result = await mlClient.post('/ats-score', {
      resume_text: resume.rawText,
      job_description: jobDescription,
    });

    // Update stored ATS score
    await req.prisma.resume.update({
      where: { id: resumeId },
      data: { atsScore: result.data.total_score },
    });

    res.json(result.data);
  } catch (err) { next(err); }
});

// POST /api/resume/tailor
router.post('/tailor', authenticate, async (req, res, next) => {
  try {
    const { resumeId, jobTitle, companyName, jobDescription } = req.body;
    const resume = await req.prisma.resume.findFirst({
      where: { id: resumeId, userId: req.user.id },
    });
    if (!resume) return res.status(404).json({ error: 'Resume not found' });

    const result = await mlClient.post('/tailor-resume', {
      resume_text: resume.rawText,
      job_title: jobTitle,
      company_name: companyName,
      job_description: jobDescription,
    });
    res.json(result.data);
  } catch (err) { next(err); }
});

// POST /api/resume/cover-letter
router.post('/cover-letter', authenticate, async (req, res, next) => {
  try {
    const { resumeId, jobTitle, companyName, jobDescription } = req.body;
    const resume = await req.prisma.resume.findFirst({
      where: { id: resumeId, userId: req.user.id },
    });
    if (!resume) return res.status(404).json({ error: 'Resume not found' });

    const result = await mlClient.post('/cover-letter', {
      resume_text: resume.rawText,
      candidate_name: JSON.parse(resume.parsedData).name || '',
      job_title: jobTitle,
      company_name: companyName,
      job_description: jobDescription,
    });
    res.json(result.data);
  } catch (err) { next(err); }
});

module.exports = router;
