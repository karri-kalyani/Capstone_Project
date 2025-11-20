// frontend/src/main.js
import React from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import UploadPage from "./pages/UploadPage";
import QuizPage from "./pages/QuizPage";
import ResultPage from "./pages/ResultPage";
import NotFound from "./pages/NotFound";
import SummaryPage from "./pages/SummaryPage";
import "./styles/index.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />, // layout: Navbar + <Outlet />
    children: [
      { index: true, element: <UploadPage /> },
      { path: "upload", element: <UploadPage /> },
      { path: "quiz", element: <QuizPage /> },
      { path: "summary", element: <SummaryPage /> },
      { path: "result", element: <ResultPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")).render(
  <RouterProvider router={router} />
);
