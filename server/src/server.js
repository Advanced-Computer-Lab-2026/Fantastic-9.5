import { runStudentEvents } from './services/studentEventWorker.js';
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";


const PORT = process.env.PORT || 4000;
connectDB().then(() => {
  void runStudentEvents();
  app.listen(PORT, () => console.log(`Server on ${PORT}`));
});