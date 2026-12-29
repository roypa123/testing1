import {api} from "./axios";
import type {LoginRequest, RegisterRequest,RefreshRequest,LogoutRequest , LoginResponse, RegisterResponse, RefreshResponse} from "../types/auth.types";


export const AuthApi = {


    postLogin: async(payload: LoginRequest):Promise<LoginResponse> => {
        const { data } = await api.post<LoginResponse>("/auth/login", payload);
        return data;
    },

    postRegister: async(payload: RegisterRequest):Promise<RegisterResponse> => {
        const { data } = await api.post<RegisterResponse>("/auth/register", payload);
        return data;
    },

    postRefresh: async(payload: RefreshRequest):Promise<RefreshResponse> => {
        const { data } = await api.post<RefreshResponse>("/auth/refresh", payload);
        return data;
    },

    postLogout: async(payload: RefreshRequest):Promise<null> => {
        const { data } = await api.post<null>("/auth/logout", payload);
        return data;
    }





}