import { useTodos } from "../../hooks/useTodos";
import AddTodo from "./components/AddTodo";
import TodoFilters from "./components/TodoFilters";
import TodoList from "./components/TodoList";
import TodoStats from "./components/TodoStats";

function Home() {
  const { data: todos = [], isLoading, isError } = useTodos();

  if (isLoading) return <p>Loading todos...</p>;

  if (isError) return <p>Failed to load todos.</p>;

  return (
    <div style={{ maxWidth: 600, margin: "50px  auto" }}>
      <h1>Todo Application</h1>

      <AddTodo />

      <TodoFilters />

      <TodoList todos={todos} />

      <hr />

      <TodoStats todos={todos} />
    </div>
  );
}

export default Home;
