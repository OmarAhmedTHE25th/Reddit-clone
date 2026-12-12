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
import CreateCommunityPage from './pages/CreateCommunityPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import SearchPage from './pages/SearchPage';
import MessagesPage from './pages/MessagesPage';
import ChatPage from './pages/ChatPage';
import NotificationsPage from './pages/NotificationsPage';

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
                <Route
                    path="/communities/create"
                    element={
                        <RequireAuth
                            title="Log in to create a community"
                            message="You need to be logged in before creating a community."
                        >
                            <CreateCommunityPage />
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
                    path="/messages"
                    element={
                        <RequireAuth
                            title="Log in to see your messages"
                            message="You need to be logged in to read and send direct messages."
                        >
                            <MessagesPage />
                        </RequireAuth>
                    }
                />
                <Route
                    path="/messages/:username"
                    element={
                        <RequireAuth
                            title="Log in to chat"
                            message="You need to be logged in to send direct messages."
                        >
                            <ChatPage />
                        </RequireAuth>
                    }
                />
                <Route
                    path="/notifications"
                    element={
                        <RequireAuth
                            title="Log in to see your notifications"
                            message="You need to be logged in to see replies to your posts and comments."
                        >
                            <NotificationsPage />
                        </RequireAuth>
                    }
                />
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