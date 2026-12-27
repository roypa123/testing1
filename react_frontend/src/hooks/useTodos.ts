import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { todoApi } from "../api/HomeApi";
import type { CreateTodoDto, Todo } from "../types/Home.types";

export const todoKeys = {
  all: ["Todos"] as const,
  lists: () => [...todoKeys.all, "list"] as const,
};

export function useTodos() {
  return useQuery({
    queryKey: todoKeys.lists(),
    queryFn: todoApi.getTodos,
  });
}

export function useCreateTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTodoDto) => todoApi.createTodo(payload),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: todoKeys.all,
      });
    },
  });
}

export function useUpdateTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<Todo> }) =>
      todoApi.updateTodo(id, payload),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: todoKeys.all,
      });
    },
  });
}

export function useDeleteTodo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: todoApi.deleteTodo,

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: todoKeys.all,
      });
    },
  });
}
