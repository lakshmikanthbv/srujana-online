"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const auth_1 = require("../middleware/auth");
const validation_1 = require("../utils/validation");
const validation_2 = require("../utils/validation");
const userController_1 = require("../controllers/userController");
const router = express_1.default.Router();
router.use(auth_1.authenticate);
router.get('/profile', userController_1.getUserProfile);
router.put('/profile', (0, validation_1.validate)(validation_2.updateProfileSchema), userController_1.updateUserProfile);
router.get('/favorites', userController_1.getUserFavorites);
router.post('/favorites/:songId', userController_1.addToFavorites);
router.delete('/favorites/:songId', userController_1.removeFromFavorites);
exports.default = router;
//# sourceMappingURL=users.js.map