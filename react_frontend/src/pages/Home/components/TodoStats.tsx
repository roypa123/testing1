import type { Todo } from "../../../types/Home.types";

interface TodoStatsProps {
  todos: Todo[];
}

function TodoStats({ todos }: TodoStatsProps) {
  return (
    <>
      <p>Total: {todos.length}</p>

      <p>Completed: {todos.filter((todo) => todo.completed).length}</p>
    </>
  );
}

export default TodoStats;
