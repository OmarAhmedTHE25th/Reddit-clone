import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/layout/Navbar';
import AuthModal from './components/auth/AuthModal';
import RequireAuth from './components/auth/RequireAuth';
import HomePage from './pages/HomePage';
import PopularPage from './pages/PopularPage';
import CommunityPage from './pages/CommunityPage';
import PostPage from './pages/PostPage';
import CreatePostPage from './pages/CreatePostPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import SearchPage from './pages/SearchPage';

export default function App() {
    return (
        <AuthProvider>
            <Navbar />
            <AuthModal />
            <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/popular" element={<PopularPage />} />
                <Route path="/r/:community" element={<CommunityPage />} />
                <Route
                    path="/r/:community/submit"
                    element={
                        <RequireAuth
                            title="Log in to create a post"
                            message="You need to be logged in before posting in a community."
                        >
                            <CreatePostPage />
                        </RequireAuth>
                    }
                />
                <Route
                    path="/r/:community/comments/:postId/:slug?"
                    element={<PostPage />}
                />
                <Route
                    path="/submit"
                    element={
                        <RequireAuth
                            title="Log in to create a post"
                            message="You need to be logged in before creating a post."
                        >
                            <CreatePostPage />
                        </RequireAuth>
                    }
                />
                <Route path="/u/:username" element={<ProfilePage />} />
                <Route
                    path="/settings"
                    element={
                        <RequireAuth
                            title="Sign in to edit your profile"
                            message="You need to be logged in to access user settings."
                        >
                            <SettingsPage />
                        </RequireAuth>
                    }
                />
                <Route path="/search" element={<SearchPage />} />
                <Route
                    path="*"
                    element={
                        <div className="page-container">
                            <div className="card card-body">Page not found (404)</div>
                        </div>
                    }
                />
            </Routes>
        </AuthProvider>
    );
}