import { app } from "./app.js";

const port = Number(process.env.PORT ?? 4001);

app.listen(port, (error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API:  http://localhost:${port}/api/todos`);
  console.log(`Docs: http://localhost:${port}/docs`);
});
