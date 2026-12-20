export function canLeaveCloudEditorState({ dirty, confirmDiscard }) {
  return !dirty || confirmDiscard();
}
