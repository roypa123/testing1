import { useMemo, useState } from "react";

import {
  useTodos,
  useCreateTodo,
  useUpdateTodo,
  useDeleteTodo,
} from "../../hooks/useTodos";

import { useTodoStore } from "../../store/HomeStore";

function Home() {
  const [title, setTitle] = useState("");

  const { data: todos = [], isLoading, isError } = useTodos();

  const createMutation = useCreateTodo();
  const updateMutation = useUpdateTodo();
  const deleteMutation = useDeleteTodo();

  const search = useTodoStore((state) => state.search);
  const filter = useTodoStore((state) => state.filter);

  const setSearch = useTodoStore((state) => state.setSearch);
  const setFilter = useTodoStore((state) => state.setFilter);

  ///////////////
  const handleAdd = () => {
    if (!title.trim()) return;

    createMutation.mutate(
      { title: title.trim(), description: "", completed: false },
      {
        onSuccess: () => setTitle(""),
      },
    );
  };

  const handleToggle = (id: number, completed: boolean) => {
    updateMutation.mutate({
      id,
      payload: { completed: !completed },
    });
  };

  const handleDelete = (id: number) => {
    deleteMutation.mutate(id);
  };

  const filteredTodos = useMemo(() => {
    return todos.filter((todo) => {
      const matchesSearch = todo.title
        .toLowerCase()
        .includes(search.toLocaleLowerCase());

      const matchesFilter =
        filter === "all" ||
        (filter === "active" && !todos.completed) ||
        (filter === "completed" && todos.completed);

      return matchesSearch && matchesFilter;
    });
  }, [todos, search, filter]);

  //////////////////
  if (isLoading) return <p>Loading todos...</p>;

  if (isError) return <p>Failed to load todos.</p>;

  return (
    <div style={{ maxWidth: 600, margin: "50px  auto" }}>
      <h1>Todo Application</h1>

      <div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter task..."
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />

        <button onClick={handleAdd} disabled={createMutation.isPending}>
          {createMutation.isPending ? "Adding..." : "Add"}
        </button>
      </div>


      <div style={{margin: "20px 0"}}>
        {(["all", "active", "completed"] as const).map((item)=>(
            <button
              key = {item}
              onClick={() => setFilter(item)}
              style={{ marginRight: 10}}
            >
            {item.toUpperCase()}

            </button>
        ))}

      </div>

      {filteredTodos.length === 0 ? (
        <p>No todos found</p>
      ):(

        filteredTodos.map((todo)=>(

            <div
              key={todo.id}
              style={{
                display:"flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <input
                type="checkbox"
                checked={todo.completed}
                onChange={()=>
                    handleToggle(todo.id, todo.completed)
                }
              />

              <span
                style={{
                    flex: 1,
                    textDecoration: todo.completed
                        ? "line-through"
                        : "none"
                }}
              >
                {todo.title}


              </span>

              {/* <button onClick={()=>handleDelete{todo.id}}>
                Delete


              </button> */}




            </div>

        ))

      )}




      /////////////////////

      <hr />
      
      <p>Total: {todos.length}</p>

      <p>
        Completed: {todos.filter((todo)=>todo.completed).length}
      </p>

      <p>
        Active: {todos.filter((todo)=>!todo.completed).length}
      </p>



    </div>
  );
}

export default Home;
