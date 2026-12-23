# Security Policy / 安全政策

## Supported Versions / 支持的版本

| Version | Supported          |
| ------- | ------------------ |
| 2.x.x   | :white_check_mark: |
| 1.x.x   | :white_check_mark: |

## Reporting a Vulnerability / 报告漏洞

### English

We take the security of 2FA Manager seriously. If you discover a security vulnerability, please report it responsibly.

**How to Report:**

1. **Do NOT** open a public GitHub issue for security vulnerabilities
2. Create a private security advisory at: [GitHub Security Advisory](https://github.com/wuzf/2fa/security/advisories/new)
3. Or email security concerns to the maintainer (see profile)

**Please include:**

- Description of the vulnerability
- Steps to reproduce
- Potential impact assessment
- Suggested fix (if any)

**What to Expect:**

- **Acknowledgment**: Within 48 hours
- **Initial Assessment**: Within 7 days
- **Resolution Timeline**: Depends on severity
  - Critical: 24-72 hours
  - High: 7 days
  - Medium: 30 days
  - Low: 90 days

### 中文

我们非常重视 2FA Manager 的安全性。如果您发现安全漏洞，请负责任地报告。

**如何报告：**

1. **不要** 在公开的 GitHub issue 中报告安全漏洞
2. 在此建立私密安全公告: [GitHub Security Advisory](https://github.com/wuzf/2fa/security/advisories/new)
3. 或发送邮件给维护者（见个人资料）

**请包含：**

- 漏洞描述
- 复现步骤
- 潜在影响评估
- 建议的修复方案（如有）

**预期响应时间：**

- **确认收到**: 48 小时内
- **初步评估**: 7 天内
- **解决时间线**: 取决于严重程度
  - 严重: 24-72 小时
  - 高危: 7 天
  - 中等: 30 天
  - 低危: 90 天

---

<a name="storage-en"></a>

## Where your data goes

```mermaid
flowchart LR
    B["Browser / PWA"] <-->|HTTPS| W["Your Cloudflare Worker"]
    E["Browser extension"] <-->|HTTPS| W
    W <--> K["Workers KV"]
    W <--> D["Durable Objects"]
    W -->|Optional backups| R["WebDAV / S3 / OneDrive / Google Drive"]
```

- **Your instance.** The Worker can read account secrets. It stores data in KV and uses Durable Objects to coordinate writes and manage themes. Limit access to the Cloudflare account, deployment credentials and code. Use only sample accounts on a shared demo.
- **Encryption at rest.** Set `ENCRYPTION_KEY` before adding accounts. Without it, the app stores secrets in plaintext. With it, the Worker encrypts stored secrets, backup credentials and new backups with AES-256-GCM. The Worker can decrypt them. This protection does not extend to ordinary exports or previously created plaintext files.
- **Devices.** Protect your browser profile and device. The web app supports offline use. The extension can read secrets to generate codes and optionally keeps a separate offline cache without a separate password. Authorize autofill only on sites you trust. See [extension privacy](../extension/PRIVACY.md).
- **Themes and custom code.** An active v2 theme or custom script runs with the page’s permissions. It can read account data and send network requests. Review the source and version before applying. Open `/?safeMode=1` on your instance to bypass a broken theme temporarily. See [theme permissions](../docs/THEMES.md).
- **Sharing.** Anyone with a URL containing an OTP secret can generate future codes. Keep such links, QR codes, exports and logs out of public posts and issue reports.

### Recovering or moving accounts

1. Save the original `ENCRYPTION_KEY` separately from the Worker and keep a backup outside that Cloudflare account. The login password cannot recover an encrypted backup if you lose the key.
2. On a trusted destination, configure the same key before restoring an encrypted backup. Preview the file in the restore dialog, verify the account list and test sign-in before retiring the old instance. Keep service recovery codes separately.
3. Account backups exclude themes. Save appearance settings separately. For a normal upgrade, use [Sync Upstream](../docs/DEPLOYMENT.md) on the existing instance.

<a name="storage-zh"></a>

## 資料如何儲存與恢復

- **自己的實例**　瀏覽器、PWA 和擴充功能通過 HTTPS 訪問你部署的 Worker。Worker 能讀取帳戶金鑰，使用 KV 儲存資料，通過 Durable Objects 協調寫入和管理主題。限制 Cloudflare 帳戶、部署憑據和程式碼的訪問許可權。共享示範站只使用虛構資料。
- **儲存加密**　建議在新增帳戶前設定 `ENCRYPTION_KEY`。未設定時，應用以明文儲存金鑰。設定後，Worker 用 AES-256-GCM 加密儲存的金鑰、遠端備份憑據和新建備份，讀取時可解密。普通匯出檔案和以前產生的明文備份需要單獨保護。
- **裝置**　網頁支援離線使用。瀏覽器擴充功能可讀取金鑰來產生驗證碼，開啟離線快取後會在本機單獨儲存金鑰，快取沒有獨立密碼保護。請保護裝置與瀏覽器配置，只向可信網站授權自動填充。詳見[擴充功能隱私政策](../extension/PRIVACY.md)。
- **主題與自定義程式碼**　啟用的 v2 主題或自定義指令碼擁有頁面許可權，能讀取帳戶資料併發起網路請求。啟用前請核對來源和版本。主題異常時，可訪問實例的 `/?safeMode=1` 臨時停用主題。詳見[主題指南](../docs/THEMES.md)。
- **分享**　拿到含有金鑰的網址就能產生後續驗證碼。請勿在公開帖子或問題報告中附上這些連結、QR Code、匯出檔案或含有金鑰的日誌。

### 遷移和恢復帳戶

1. 在 Worker 之外單獨儲存 `ENCRYPTION_KEY` 原值，並在該 Cloudflare 帳戶以外保留一份備份。丟失原金鑰後，登入密碼無法解密已有備份。
2. 恢復加密備份前，在可信的目標實例配置同一金鑰。通過「還原配置」預覽檔案、核對帳戶，再執行恢復。驗證登入成功後再停用舊實例。各服務的恢復碼也要單獨保管。
3. 帳戶自動備份不含主題，請單獨備份外觀。日常升級請在原實例使用 [Sync Upstream](../docs/DEPLOYMENT.md)。

---

## Security Best Practices for Users / 用户安全最佳实践

### English

1. **Encryption Key**: Always set `ENCRYPTION_KEY` in production environments
2. **Strong Password**: Use a strong password (12+ characters, mixed case, numbers, symbols)
3. **HTTPS Only**: Always access via HTTPS (enforced by Cloudflare)
4. **Regular Backups**: Enable automatic backups and test restoration periodically
5. **Access Control**: Limit who has access to the Cloudflare Worker and KV namespace
6. **Monitor Access**: Check Cloudflare analytics for unusual access patterns
7. **Update Regularly**: Keep dependencies updated by running `npm audit` periodically

### 中文

1. **加密密钥**: 生产环境必须设置 `ENCRYPTION_KEY`
2. **强密码**: 使用强密码（12+ 字符，混合大小写、数字、符号）
3. **仅 HTTPS**: 始终通过 HTTPS 访问（由 Cloudflare 强制）
4. **定期备份**: 启用自动备份并定期测试恢复
5. **访问控制**: 限制对 Cloudflare Worker 和 KV 命名空间的访问
6. **监控访问**: 检查 Cloudflare 分析以发现异常访问模式
7. **定期更新**: 定期运行 `npm audit` 保持依赖更新

---

## Security Features / 安全特性

| Feature              | Description                                                                      |
| -------------------- | -------------------------------------------------------------------------------- |
| **AES-GCM 256-bit**  | Stored secrets and new backups are encrypted when `ENCRYPTION_KEY` is configured |
| **PBKDF2**           | Password hashing with 100,000 iterations and SHA-256                             |
| **HttpOnly Cookies** | JWT tokens stored in HttpOnly, Secure, SameSite=Strict cookies                   |
| **Rate Limiting**    | Limits repeated attempts on protected endpoints                                  |
| **CSP Headers**      | Content Security Policy headers reduce exposure to XSS                           |
| **Input Validation** | Comprehensive input validation and sanitization                                  |

---

## Acknowledgments / 致谢

We thank the security researchers who have helped improve this project.

| Researcher | Vulnerability | Date |
| ---------- | ------------- | ---- |
| -          | -             | -    |

---

## Security Audit History / 安全审计历史

| Date | Auditor    | Scope         | Result  |
| ---- | ---------- | ------------- | ------- |
| -    | Self-audit | Full codebase | Ongoing |
