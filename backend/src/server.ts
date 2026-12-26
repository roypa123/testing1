import "dotenv/config";
import { app } from "./app.js";
import { io } from "./realtime.js";

const port = Number(process.env.PORT ?? 4000);

const server = app.listen(port, (error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API:  http://localhost:${port}/api`);
  console.log(`Docs: http://localhost:${port}/docs`);
});
io.attach(server); // live updates on the same port
