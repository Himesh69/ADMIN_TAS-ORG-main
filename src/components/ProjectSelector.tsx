import React, { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useAuthStore } from "../store/authStore";

const ProjectSelector = ({
  onSelect,
}: {
  onSelect: (id: string, name: string) => void;
}) => {
  const { user, userData } = useAuthStore();
  const [projects, setProjects] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProjects = async () => {
      if (!user?.uid) {
        setProjects([]);
        return;
      }
      try {
        setError(null);
        const isAdmin = ["admin", "super_admin"].includes(
          (userData?.role || "").toLowerCase()
        );
        const q = isAdmin
          ? collection(db, "projects")
          : query(
              collection(db, "projects"),
              where("members", "array-contains", user.uid)
            );
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setProjects(data);
      } catch (err) {
        console.error("Failed to load projects for selector:", err);
        setError("Failed to load projects");
        setProjects([]);
      }
    };
    fetchProjects();
  }, [user?.uid, userData?.role]);

  return (
    <div className="mb-4">
      <label className="block mb-1 font-semibold">Select a Project:</label>
      <select
        onChange={(e) => {
          const selected = projects.find((p) => p.id === e.target.value);
          if (selected) onSelect(selected.id, selected.name);
        }}
        className="w-full p-2 border rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-gray-700"
      >
        <option value="">-- Choose --</option>
        {projects.map((proj) => (
          <option key={proj.id} value={proj.id}>
            {proj.name}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
};

export default ProjectSelector;
