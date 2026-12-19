const express = require('express');
const {
  createDocument,
  getAllDocuments,
  getDocumentById,
} = require('../controllers/documentController');

const router = express.Router();

router.post('/', createDocument);
router.get('/', getAllDocuments);
router.get('/:id', getDocumentById);

module.exports = router;
