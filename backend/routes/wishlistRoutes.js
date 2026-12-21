import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { getWishlist, toggleWishlist } from '../controllers/wishlistController.js';

const router = express.Router();

router.use(authenticate);
router.get('/', getWishlist);
router.post('/:packageId/toggle', toggleWishlist);

export default router;
