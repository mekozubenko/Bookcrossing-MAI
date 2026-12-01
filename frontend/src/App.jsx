import { BrowserRouter, Routes, Route } from "react-router-dom";

import Header from "./components/Header";
import ProtectedRoute from "./components/ProtectedRoute";

import Home from "./pages/Home";
import Catalog from "./pages/Catalog";
import Book from "./pages/Book";
import GiveBook from "./pages/GiveBook";
import EditBook, { EditAccountBook } from "./pages/EditBook";
import Privacy from "./pages/Privacy";
import NotFound from "./pages/NotFound";
import Register from "./pages/Register";
import Verification from "./pages/Verification";
import Account from "./pages/Account";
import Login from "./pages/Login";

function App() {
  return (
    <BrowserRouter>
      <Header />

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/catalog" element={<Catalog />} />
        <Route path="/books/:id" element={<Book />} />
        <Route
          path="/give"
          element={<ProtectedRoute><GiveBook /></ProtectedRoute>}
        />
        <Route path="/edit/:token" element={<EditBook />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verification" element={<Verification />} />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <Account />
            </ProtectedRoute>
          }
        />
        <Route
          path="/account/listings/:id/edit"
          element={
            <ProtectedRoute>
              <EditAccountBook />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
