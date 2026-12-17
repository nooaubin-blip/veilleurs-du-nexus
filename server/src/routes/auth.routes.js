// Définition des routes HTTP d'authentification et de profil.
import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();

// Limitation des tentatives sur les routes sensibles.
const authLimiter = rateLimit({ windowMs: 60_000, max: 15 });

router.post('/register', authLimiter, auth.register);
router.post('/login', authLimiter, auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireAuth, auth.me);
router.get('/profile', requireAuth, auth.profile);
router.get('/cosmetics', auth.cosmetics);
router.post('/equip/avatar', requireAuth, auth.equipAvatar);
router.post('/equip/skin', requireAuth, auth.equipSkin);

export default router;
