import { useMemo } from "react";

import { useTodoStore } from "../../../store/HomeStore";
import type { Todo } from "../../../types/Home.types";
import TodoItem from "./TodoItem";

interface TodoListProps {
  todos: Todo[];
}

function TodoList({ todos }: TodoListProps) {
  const search = useTodoStore((state) => state.search);
  const filter = useTodoStore((state) => state.filter);

  const filteredTodos = useMemo(() => {
    return todos.filter((todo) => {
      const matchesSearch = todo.title
        .toLowerCase()
        .includes(search.toLocaleLowerCase());

      const matchesFilter = filter === "all" || filter === "completed";

      return matchesSearch && matchesFilter;
    });
  }, [todos, search, filter]);

  if (filteredTodos.length === 0) return <p>No todos found</p>;

  return filteredTodos.map((todo) => <TodoItem key={todo.id} todo={todo} />);
}

export default TodoList;
