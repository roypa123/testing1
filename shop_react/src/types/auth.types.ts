export interface LoginRequest{
    email: string;
    password: string;
}

export interface RegisterRequest{
    name: string;
    email: string;
    password: string;
}

export interface RefreshRequest{
    refreshToken: string;
}

export interface LogoutRequest {
    refreshToken: string;
}

