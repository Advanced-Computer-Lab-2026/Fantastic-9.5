import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import courseOfferingsRoutes from "./routes/courseOfferings.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/course-offerings", courseOfferingsRoutes);

export default app;