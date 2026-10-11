export interface Work {
  id: string;
  title: string;
  tags: string[];
  plays: number;
  remixes: number;
  likes: number;
  poster: string;
  banner: string;
  video?: string;
}

// Public reference fixtures observed 2026-10-11. Not a live community API.
export const works: Work[] = [
  { id: 'prd_01M1WTBSGYKTTYXS1JB9WAJBMV', title: '机械姬', tags: ['恋爱', '科幻', '冒险'], plays: 415, remixes: 2, likes: 5, poster: 'e0ac71143b7f05a99da7.webp', banner: 'cf02ee285ae2dd6b9606.webp', video: '17c034343a632c637dae.mp4' },
  { id: 'prd_01M39PVNEBF670E00XV97ATVP1', title: '甜心派', tags: ['恋爱', '恐怖'], plays: 68, remixes: 0, likes: 0, poster: '02ecfe169e39cbf86cb0.webp', banner: 'a388d5580edf3f34af30.webp' },
  { id: 'prd_01M1XTD09YJ9K4TCS67W63VC5S', title: '盗墓本', tags: ['悬疑', '恐怖', '冒险'], plays: 216, remixes: 0, likes: 2, poster: '1d7ee0488cad4c95be23.webp', banner: 'dcd93a520d756a0882a3.webp' },
];
export const author = '鳄鱼在严肃观看中';
export const inspiration = ['假面舞会的华尔兹', '宿命的羁绊', '穿书后我成了反派', '血族契约', '校园甜宠'];
export const alternateInspiration = ['海边小镇的治愈日常', '穿越到自己写的小说里', '机器人与人类的百年之约', '侦探事务所的连环谜题', '魔法学院的新生第一天'];
// Independently written prompt fixtures; the labels and two-batch interaction were observed on the source.
export const inspirationPrompt = (title: string) => `以“${title}”为主题，创作一段有明确人物关系和选择分支的互动剧情。先交代主角所处的环境、眼前的目标和不能轻易说出的秘密，再通过一次意外相遇推动故事发展。请让人物对话体现不同立场，并在关键时刻提供两个会改变关系或后续线索的选择。为每个分支写出即时反馈，保持情绪和行动的因果连贯，最后留下一个可以继续展开的悬念。`;
export const placeholder = '比如：写一个 3 章恐怖短剧，主角是女高中生阮笙… 输入 @ 引用 storyline / 角色 / 章节';
export const sourceAsset = (file: string) => `/reference/${file}`;
export type Page = '/' | '/projects' | '/assets';
export type ModalName = 'login' | 'prompt' | 'contact' | null;
