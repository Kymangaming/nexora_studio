export default {
  async fetch(request, env, ctx) {
    // اینجا می‌توانید منطق سرورلس خود را بنویسید
    return new Response("Hello from Worker!");
  },
};
