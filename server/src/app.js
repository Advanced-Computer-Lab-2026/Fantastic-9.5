import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import studentRoutes from "./routes/student.routes.js";
import advisorRoutes from "./routes/advisor.routes.js";
import termRoutes from "./routes/term.routes.js";
import courseRoutes from "./routes/course.routes.js";
import offeringRoutes from "./routes/offering.routes.js";
import scheduleTemplateRoutes from "./routes/scheduleTemplate.routes.js";
import scheduleRoutes from "./routes/schedule.routes.js";
import preferenceRoutes from "./routes/preference.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import scheduleActivityRoutes from "./routes/scheduleActivity.routes.js";
import pendingWorkRoutes from "./routes/pendingWork.routes.js";
import graduationPlanRoutes from "./routes/graduationPlan.routes.js";
import exitExamRoutes from "./routes/exitExam.routes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/advisors", advisorRoutes);
app.use("/api/terms", termRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/offerings", offeringRoutes);
app.use("/api/schedule-templates", scheduleTemplateRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/preferences", preferenceRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/schedule-activity", scheduleActivityRoutes);
app.use("/api/pending-work", pendingWorkRoutes);
app.use("/api/graduation-plans", graduationPlanRoutes);
app.use("/api/exit-exam-requests", exitExamRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;