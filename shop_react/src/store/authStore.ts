import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {  User } from "../types/auth.types";


interface AuthStore{

    user: User | null
    accessToken: string | null
    refreshToken: string | null
    isAuthenticated: boolean;

    login: (user: User, accessToken: string, refreshToken: string) => void;

    register: (user: User, accessToken: string, refreshToken: string) => void;

    logout: () => void;

 
}

export const useAuthStore = create<AuthStore>()(
    persist(
        (set) => ({
            user: null,
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,


            login: (user, accessToken, refreshToken) => {
                set({
                    user,
                    accessToken,
                    refreshToken,
                    isAuthenticated: true
                })
            },

            register: (user, accessToken, refreshToken) => {
                set({
                    user,
                    accessToken,
                    refreshToken,
                    isAuthenticated: true
                })
            },

            logout: () => {
                set({
                    user: null,
                    accessToken: null,
                    refreshToken: null,
                    isAuthenticated: false
                })
            },

        }),
        {
            name: "auth-storage"
        }
    )
)