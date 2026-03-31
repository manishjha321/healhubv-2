import { useState, useEffect, useCallback } from "react";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { supabase, setSupabaseAuth } from "../supabase";
import { incrementPostCount } from "../lib/feedQueries";

export function useFeedUser() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [feedUser,     setFeedUser]     = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [authChecked,  setAuthChecked]  = useState(false);

  const syncUser = useCallback(async (fbUser) => {
    if (!fbUser) {
      await setSupabaseAuth(null);
      setFirebaseUser(null);
      setFeedUser(null);
      setLoading(false);
      setAuthChecked(true);
      return;
    }

    try {
      await setSupabaseAuth(fbUser);

      const { data, error } = await supabase
        .from("feed_users")
        .select("*")
        .eq("id", fbUser.uid)
        .single();

      if (error && error.code !== "PGRST116") throw error;

      setFirebaseUser(fbUser);
      setFeedUser(data || null);
    } catch (err) {
      console.error("syncUser error:", err);
      setFirebaseUser(fbUser);
      setFeedUser(null);
    } finally {
      setLoading(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      syncUser(fbUser);
    });
    return unsubscribe;
  }, [syncUser]);

  const registerUsername = useCallback(async (usernameOrObj, interestsArg = []) => {
    const isObj       = typeof usernameOrObj === "object" && usernameOrObj !== null;
    const username    = isObj ? usernameOrObj.username    : usernameOrObj;
    const interests   = isObj ? (usernameOrObj.interests  || []) : (interestsArg || []);
    const displayName = isObj ? usernameOrObj.displayName : null;
    const bio         = isObj ? usernameOrObj.bio         : null;

    if (!firebaseUser) throw new Error("Not authenticated");

    const { data, error } = await supabase
      .from("feed_users")
      .insert({
        id:                   firebaseUser.uid,
        email:                firebaseUser.email,
        username:             username.toLowerCase().trim(),
        display_name:         displayName?.trim() || username,
        bio:                  bio?.trim() || null,
        interests:            interests || [],
        post_count:           0,
        follower_count:       0,
        following_count:      0,
        unread_notifications: 0,
      })
      .select()
      .single();

    if (error) throw error;
    setFeedUser(data);
    return data;
  }, [firebaseUser]);

  const handlePostCreated = useCallback(async () => {
    if (!feedUser) return;
    try {
      await incrementPostCount(feedUser.id);
      setFeedUser(prev => prev ? { ...prev, post_count: (prev.post_count || 0) + 1 } : prev);
    } catch (err) {
      console.error("handlePostCreated error:", err);
    }
  }, [feedUser]);

  const refreshFeedUser = useCallback(async () => {
    if (!firebaseUser) return;
    const { data } = await supabase
      .from("feed_users")
      .select("*")
      .eq("id", firebaseUser.uid)
      .single();
    if (data) setFeedUser(data);
  }, [firebaseUser]);

  const updateFeedUser = useCallback((updates) => {
    setFeedUser(prev => prev ? { ...prev, ...updates } : prev);
  }, []);

  const needsUsername = authChecked && !!firebaseUser && !feedUser;

  return {
    firebaseUser,
    feedUser,
    loading,
    authChecked,
    needsUsername,
    registerUsername,
    handlePostCreated,
    updateFeedUser,
    refreshFeedUser,
  };
}