<script setup>
// 站点底部导航（多栏页脚）：品牌区 + 探索 / 开始创作 / 技术栈 三栏 + 版权行
// 参考经典站点页脚布局，配色贴合喰种主题（黑 / 骨白 / 绯红）
</script>

<template>
  <footer class="site-footer no-print">
    <div class="sf-inner">
      <div class="sf-brand">
        <div class="sf-logo">
          <span class="sf-star">✦</span> 简历优化建议助手
        </div>
        <p class="sf-desc">
          一起打磨简历、优化表达，<br />
          让每一份认真都有回响。
        </p>
      </div>

      <div class="sf-cols">
        <div class="sf-col">
          <h4>探索</h4>
          <RouterLink to="/dashboard">工作台</RouterLink>
          <RouterLink to="/resumes">我的简历</RouterLink>
          <RouterLink to="/assistant">AI 助手</RouterLink>
          <RouterLink to="/profile">个人中心</RouterLink>
        </div>
        <div class="sf-col">
          <h4>开始创作</h4>
          <RouterLink to="/resumes/edit">AI 生成初稿</RouterLink>
          <RouterLink to="/resumes/edit">新建空白简历</RouterLink>
          <RouterLink to="/assistant">简历问题答疑</RouterLink>
          <RouterLink to="/resumes">优化建议与终稿</RouterLink>
        </div>
        <div class="sf-col sf-tech">
          <h4>技术栈</h4>
          <span>Vue 3 + Vite + Pinia</span>
          <span>Express + Node.js</span>
          <span>SQLite · 四表外键索引</span>
          <span>OpenAI 兼容大模型</span>
        </div>
      </div>
    </div>

    <div class="sf-bottom">
      <span>© 2026 简历优化建议助手 · 由每一位求职者共同书写</span>
      <span class="sf-meta">Vue 3 + Express + SQLite · 喰种主题 <i>❄</i></span>
    </div>
  </footer>
</template>
