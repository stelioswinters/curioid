function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * A Career Suite save may update only the career payload and timestamp of one
 * already-persisted Studio project. Reject the automatic merge if any other
 * field or project changed since Studio's baseline.
 */
export function isCareerOnlyWorkspaceUpdate(baselineProjects, remoteProjects, updatedProjectId) {
  if (!Array.isArray(baselineProjects) || !Array.isArray(remoteProjects)
      || typeof updatedProjectId !== 'string' || !updatedProjectId) return false;
  const index = projects => {
    const result = new Map();
    for (const project of projects) {
      if (!isRecord(project) || typeof project.id !== 'string' || !project.id || result.has(project.id)) return null;
      result.set(project.id, project);
    }
    return result;
  };
  const before = index(baselineProjects);
  const after = index(remoteProjects);
  if (!before || !after || before.size !== after.size || !before.has(updatedProjectId)) return false;
  for (const [id, original] of before) {
    const latest = after.get(id);
    if (!latest) return false;
    if (id === updatedProjectId) {
      const oldComparable = clone(original);
      const newComparable = clone(latest);
      delete oldComparable.career;
      delete newComparable.career;
      delete oldComparable.updatedAt;
      delete newComparable.updatedAt;
      if (JSON.stringify(oldComparable) !== JSON.stringify(newComparable)) return false;
    } else if (JSON.stringify(original) !== JSON.stringify(latest)) {
      return false;
    }
  }
  return true;
}

/**
 * Merge a persisted Career Suite update into the Studio project's in-memory
 * copy without replacing other fields that may still be unsaved in this tab.
 * Returns null for a mismatched or uncloneable project pair.
 */
export function mergeRemoteCareerIntoLocalStudioProject(localProject, remoteProject) {
  if (!isRecord(localProject) || !isRecord(remoteProject)
      || typeof localProject.id !== 'string' || !localProject.id
      || remoteProject.id !== localProject.id) return null;
  try {
    const merged = clone(localProject);
    if (Object.hasOwn(remoteProject, 'career')) merged.career = clone(remoteProject.career);
    else delete merged.career;
    if (typeof remoteProject.updatedAt === 'string') merged.updatedAt = remoteProject.updatedAt;
    return merged;
  } catch {
    return null;
  }
}
