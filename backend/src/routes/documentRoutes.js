const express = require('express');
const {
  createDocument,
  getAllDocuments,
  getDocumentById,
  updateDocument,
  updateBlock,
  deleteDocument,
} = require('../controllers/documentController');

const router = express.Router();

router.post('/', createDocument);
router.get('/', getAllDocuments);
router.get('/:id', getDocumentById);
router.put('/:id', updateDocument);
router.patch('/:id/blocks/:blockId', updateBlock);
router.delete('/:id', deleteDocument);

module.exports = router;
