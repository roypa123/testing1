


import { Route, Routes } from "react-router-dom";
import Home from "../pages/Home/Home";

function AppRoutes(){
    return(
        <Routes>
            <Route path="/" element={<Home />} />

            <Route path="*" element={<h1>404 - Page Not Found</h1>} />
        </Routes>
    );
}

export default AppRoutes;