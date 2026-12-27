import { useDeleteTodo, useUpdateTodo } from "../../../hooks/useTodos";
import type { Todo } from "../../../types/Home.types";

interface TodoItemProps {
  todo: Todo;
}

function TodoItem({ todo }: TodoItemProps) {
  const updateMutation = useUpdateTodo();
  const deleteMutation = useDeleteTodo();

  const handleToggle = () => {
    updateMutation.mutate({
      id: todo.id,
      payload: { completed: !todo.completed },
    });
  };

  const handleDelete = () => {
    deleteMutation.mutate(todo.id);
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        marginBottom: 12,
      }}
    >
      <input
        type="checkbox"
        checked={todo.completed}
        onChange={handleToggle}
      />

      <span
        style={{
          flex: 1,
          textDecoration: todo.completed ? "line-through" : "none",
        }}
      >
        {todo.title}
      </span>

      <button onClick={handleDelete}>Delete</button>
    </div>
  );
}

export default TodoItem;
