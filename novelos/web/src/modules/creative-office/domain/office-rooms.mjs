/**
 * The office rooms (spec §2): ten walled rooms plus the open great hall.
 * Room metadata — identity, block, capacity and work points — lives here
 * in the domain layer so the Workflow Engine can check occupancy.
 * Isometric coordinates live in world/office-layout.ts (presentation).
 * Room numbers are stable identifiers, not a sequence: the guidance room
 * (01) is gone — its work moved to the hall counter — and the evaluation
 * room (11) is gone too, its plot now the great hall.
 */

export const OFFICE_BLOCK = Object.freeze({
  A: "A",
  B: "B",
  C: "C",
  D: "D",
});

/**
 * Room id -> metadata. Capacity is the number of workers the room can hold at
 * once; workPoints are the desks/places a worker can occupy (spec §2.1).
 */
export const OFFICE_ROOMS = Object.freeze([
  Object.freeze({
    id: "hall", block: "A", nameVi: "Đại sảnh", nameEn: "Great Hall",
    functionVi: "Tiếp đón, hướng dẫn người đưa yêu cầu tại quầy; căn tin cho nhân viên uống trà – cà phê",
    functionEn: "Welcomes and guides requesters at the counter; canteen where staff drink tea and coffee",
    capacity: 2, workPoints: 2, groupColor: 0xd4a94e,
  }),
  Object.freeze({
    id: "02", block: "A", nameVi: "Điều phối", nameEn: "Coordination",
    functionVi: "Phân loại task, xác định scope/dependency",
    functionEn: "Classifies tasks and resolves scope and dependencies",
    capacity: 2, workPoints: 2, groupColor: 0x5d8f9a,
  }),
  Object.freeze({
    id: "03", block: "B", nameVi: "Thư viện thế giới", nameEn: "World library",
    functionVi: "Truy xuất canon, Story Graph, outline, nhân vật, timeline",
    functionEn: "Retrieves canon, Story Graph, outlines, characters and timelines",
    capacity: 3, workPoints: 3, groupColor: 0x8b78bd,
  }),
  Object.freeze({
    id: "04", block: "B", nameVi: "Kho ý tưởng & motif", nameEn: "Ideas & motifs",
    functionVi: "Tra cứu ideas/motifs khi có khoảng trống sáng tạo cụ thể",
    functionEn: "Looks up ideas and motifs for a specific creative gap",
    capacity: 2, workPoints: 2, groupColor: 0x8b78bd,
  }),
  Object.freeze({
    id: "05", block: "B", nameVi: "Phòng nghiên cứu", nameEn: "Research room",
    functionVi: "Nghiên cứu bổ trợ có phạm vi và provenance",
    functionEn: "Scoped supplementary research with provenance",
    capacity: 2, workPoints: 2, groupColor: 0x8b78bd,
  }),
  Object.freeze({
    id: "06", block: "B", nameVi: "Cấu trúc dàn ý", nameEn: "Outline studio",
    functionVi: "Xác định semantic level, phát triển outline proposal, kiểm tra độ đủ",
    functionEn: "Defines semantic levels, develops outline proposals and checks sufficiency",
    capacity: 3, workPoints: 3, groupColor: 0x8b78bd,
  }),
  Object.freeze({
    id: "07", block: "C", nameVi: "Phòng chia cảnh", nameEn: "Scene breakdown",
    functionVi: "Chia chương thành các cảnh khi phù hợp",
    functionEn: "Breaks the chapter into scenes when appropriate",
    capacity: 2, workPoints: 2, groupColor: 0xb18a52,
  }),
  Object.freeze({
    id: "08", block: "C", nameVi: "Studio sáng tác", nameEn: "Writing studio",
    functionVi: "Writer / tạo prose",
    functionEn: "Writer / prose creation",
    capacity: 2, workPoints: 2, groupColor: 0xb18a52,
  }),
  Object.freeze({
    id: "09", block: "C", nameVi: "Phòng phê bình", nameEn: "Critique room",
    functionVi: "Critic DIAGNOSE, findings có evidence",
    functionEn: "Critic DIAGNOSE with evidenced findings",
    capacity: 2, workPoints: 2, groupColor: 0xb18a52,
  }),
  Object.freeze({
    id: "10", block: "D", nameVi: "Phòng biên tập", nameEn: "Editing room",
    functionVi: "Reviser khi có finding thực chất cần xử lý",
    functionEn: "Reviser when a material finding needs handling",
    capacity: 2, workPoints: 2, groupColor: 0x648b72,
  }),
  Object.freeze({
    id: "12", block: "D", nameVi: "Continuity & bàn giao", nameEn: "Continuity & handover",
    functionVi: "Đánh giá, Narrative Delta, kiểm tra/settlement continuity, lưu và trả kết quả",
    functionEn: "Evaluation, Narrative Delta, continuity checks and settlement, saving and handover",
    capacity: 3, workPoints: 3, groupColor: 0x648b72,
  }),
]);

const ROOM_BY_ID = new Map(OFFICE_ROOMS.map((room) => [room.id, room]));

export function getOfficeRoom(roomId) {
  return ROOM_BY_ID.get(roomId);
}

export function getOfficeRoomsByBlock(block) {
  return OFFICE_ROOMS.filter((room) => room.block === block);
}
