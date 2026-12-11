import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../lib/auth.js";
import type { AuthUser, UserRole } from "../modules/user/user.types.js";

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const user = session.user as unknown as AuthUser;

    if ((user.status ?? "ACTIVE") === "SUSPENDED") {
      res.status(403).json({ success: false, message: "This account is suspended" });
      return;
    }

    res.locals.user = user;
    res.locals.session = session.session;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole =
  (...roles: UserRole[]) =>
  (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user as AuthUser | undefined;
    const role = (user?.role ?? "CUSTOMER") as UserRole;

    if (!roles.includes(role)) {
      res.status(403).json({ success: false, message: "You do not have permission" });
      return;
    }

    next();
  };
