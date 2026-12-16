export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // مسیرهای API خودت را اینجا بگذار
    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, hasKey: !!env.GEMINI_API_KEY });
    }

    // بقیه درخواست‌ها بروند سراغ فایل‌های استاتیک
    return env.ASSETS.fetch(request);
  },
};
