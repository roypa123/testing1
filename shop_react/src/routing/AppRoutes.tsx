import {Route, Routes} from "react-router-dom";

function AppRoutes(){
    return (
       <Routes>
          <Route path="/" element={<h1>Hello</h1>} />
          <Route path="*" element={<h1>404 - Page Not Found</h1>} />
       </Routes>
    );
}

export default AppRoutes;