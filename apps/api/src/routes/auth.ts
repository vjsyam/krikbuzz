import { Router } from "express";
import { LoginSchema, SignupSchema } from "@krikbuzz/shared";
import { hashPassword, signToken, toPublicUser, verifyPassword } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errorHandler.js";

export const authRouter = Router();

authRouter.post("/auth/signup", async (req, res, next) => {
  try {
    const input = SignupSchema.parse(req.body);
    const email = input.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new HttpError(409, "An account with this email already exists", "EMAIL_EXISTS");
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email,
        name: input.name,
        passwordHash,
        role: "FAN", // Server-enforced default; clients cannot self-assign ADMIN
      },
    });

    const publicUser = toPublicUser(user);
    const token = signToken(publicUser);
    res.status(201).json({ token, user: publicUser });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/auth/login", async (req, res, next) => {
  try {
    const input = LoginSchema.parse(req.body);
    const email = input.email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new HttpError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const publicUser = toPublicUser(user);
    const token = signToken(publicUser);
    res.status(200).json({ token, user: publicUser });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      throw new HttpError(404, "User not found", "USER_NOT_FOUND");
    }
    res.status(200).json({ user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});
