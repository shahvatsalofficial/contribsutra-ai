// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0
// Prefix rules only. A match is redacted; it is not proof the value is live.
// Samples are built at runtime so this file does not contain a full token.

const a = (prefix, n, ch = 'a') => () => prefix + ch.repeat(n);
const hex = (prefix, n) => () => prefix + 'a'.repeat(n);
const up = (prefix, n) => () => prefix + 'A'.repeat(n);

/** @type {{id: string, provider: string, source: string, sample: () => string, rotate: string}[]} */
export const TOKEN_RULES = [
  ['github-pat', 'GitHub', 'ghp_[0-9a-zA-Z]{36}', a('ghp_', 36), 'https://github.com/settings/tokens'],
  ['github-oauth', 'GitHub', 'gho_[0-9a-zA-Z]{36}', a('gho_', 36), 'https://github.com/settings/tokens'],
  ['github-user', 'GitHub', 'ghu_[0-9a-zA-Z]{36}', a('ghu_', 36), 'https://github.com/settings/apps'],
  ['github-server', 'GitHub', 'ghs_[0-9a-zA-Z]{36}', a('ghs_', 36), 'https://github.com/settings/apps'],
  ['github-refresh', 'GitHub', 'ghr_[0-9a-zA-Z]{36}', a('ghr_', 36), 'https://github.com/settings/tokens'],
  ['github-fine', 'GitHub', 'github_pat_[A-Za-z0-9_]{15,}', a('github_pat_', 22, '1'), 'https://github.com/settings/tokens'],
  ['gitlab-pat', 'GitLab', 'glpat-[\\w-]{20}', a('glpat-', 20), 'https://gitlab.com/-/user_settings/personal_access_tokens'],
  ['gitlab-deploy', 'GitLab', 'gldt-[0-9a-zA-Z_-]{20}', a('gldt-', 20), 'https://gitlab.com'],
  ['gitlab-runner', 'GitLab', 'glrt-[0-9a-zA-Z_-]{20}', a('glrt-', 20), 'https://gitlab.com'],
  ['gitlab-job', 'GitLab', 'glcbt-[0-9a-zA-Z]{1,5}_[0-9a-zA-Z_-]{20}', () => 'glcbt-ab_' + 'a'.repeat(20), 'https://gitlab.com'],
  ['gitlab-flag', 'GitLab', 'glffct-[0-9a-zA-Z_-]{20}', a('glffct-', 20), 'https://gitlab.com'],
  ['gitlab-feed', 'GitLab', 'glft-[0-9a-zA-Z_-]{20}', a('glft-', 20), 'https://gitlab.com'],
  ['gitlab-mail', 'GitLab', 'glimt-[0-9a-zA-Z_-]{25}', a('glimt-', 25), 'https://gitlab.com'],
  ['gitlab-agent', 'GitLab', 'glagent-[0-9a-zA-Z_-]{50}', a('glagent-', 50), 'https://gitlab.com'],
  ['gitlab-oauth', 'GitLab', 'gloas-[0-9a-zA-Z_-]{64}', a('gloas-', 64), 'https://gitlab.com'],
  ['gitlab-ptt', 'GitLab', 'glptt-[0-9a-f]{40}', hex('glptt-', 40), 'https://gitlab.com'],
  ['gitlab-rrt', 'GitLab', 'GR1348941[\\w-]{20}', a('GR1348941', 20), 'https://gitlab.com'],
  ['gitlab-scim', 'GitLab', 'glsoat-[0-9a-zA-Z_-]{20}', a('glsoat-', 20), 'https://gitlab.com'],
  ['npm', 'npm', 'npm_[a-z0-9]{20,}', a('npm_', 32), 'https://www.npmjs.com/settings/~/tokens'],
  ['pypi', 'PyPI', 'pypi-AgEIcHlwaS5vcmc[\\w-]{50,}', a('pypi-AgEIcHlwaS5vcmc', 50), 'https://pypi.org/manage/account/token/'],
  ['rubygems', 'RubyGems', 'rubygems_[a-f0-9]{48}', hex('rubygems_', 48), 'https://rubygems.org/profile/edit'],
  ['stripe-secret', 'Stripe', '(?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,}', a('sk_live_', 16), 'https://dashboard.stripe.com/apikeys'],
  ['shopify-admin', 'Shopify', 'shpat_[a-fA-F0-9]{32}', hex('shpat_', 32), 'https://shopify.dev/docs/apps/build/authentication-authorization'],
  ['shopify-custom', 'Shopify', 'shpca_[a-fA-F0-9]{32}', hex('shpca_', 32), 'https://shopify.dev'],
  ['shopify-private', 'Shopify', 'shppa_[a-fA-F0-9]{32}', hex('shppa_', 32), 'https://shopify.dev'],
  ['shopify-secret', 'Shopify', 'shpss_[a-fA-F0-9]{32}', hex('shpss_', 32), 'https://shopify.dev'],
  ['clickup', 'ClickUp', 'pk_[0-9]{6,}_[A-Za-z0-9]{20,}', () => 'pk_123456_' + 'A'.repeat(24), 'https://app.clickup.com/settings/apps'],
  ['slack-bot', 'Slack', 'xoxb-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]*', () => 'xoxb-' + '1'.repeat(11) + '-' + '2'.repeat(11), 'https://api.slack.com/apps'],
  ['slack-user', 'Slack', 'xoxp-[0-9]{10,13}-[0-9]{10,13}-[0-9]{10,13}-[a-zA-Z0-9-]{28,34}', () => 'xoxp-' + '1'.repeat(11) + '-' + '2'.repeat(11) + '-' + '3'.repeat(11) + '-' + 'a'.repeat(28), 'https://api.slack.com/apps'],
  ['slack-app', 'Slack', 'xapp-[0-9]-[A-Z0-9]+-[0-9]+-[a-z0-9]+', () => 'xapp-1-' + 'A'.repeat(10) + '-2-' + 'a'.repeat(20), 'https://api.slack.com/apps'],
  ['slack-webhook', 'Slack', 'hooks\\.slack\\.com/(?:services|workflows|triggers)/[A-Za-z0-9+/]{43,56}', () => 'hooks.slack.com/services/' + 'a'.repeat(43), 'https://api.slack.com/apps'],
  ['sendgrid', 'SendGrid', 'SG\\.[a-z0-9=_\\-.]{22,}', a('SG.', 66), 'https://app.sendgrid.com/settings/api_keys'],
  ['huggingface', 'Hugging Face', 'hf_[a-z]{34}', a('hf_', 34), 'https://huggingface.co/settings/tokens'],
  ['huggingface-org', 'Hugging Face', 'api_org_[a-z]{34}', a('api_org_', 34), 'https://huggingface.co/settings/tokens'],
  ['groq', 'Groq', 'gsk_[A-Za-z0-9]{20,}', a('gsk_', 32), 'https://console.groq.com/keys'],
  ['replicate', 'Replicate', 'r8_[A-Za-z0-9]{20,}', a('r8_', 32), 'https://replicate.com/account/api-tokens'],
  ['anthropic', 'Anthropic', 'sk-ant-api03-[a-zA-Z0-9_\\-]{20,}AA', () => 'sk-ant-api03-' + 'a'.repeat(93) + 'AA', 'https://console.anthropic.com/settings/keys'],
  ['anthropic-admin', 'Anthropic', 'sk-ant-admin01-[a-zA-Z0-9_\\-]{20,}AA', () => 'sk-ant-admin01-' + 'a'.repeat(93) + 'AA', 'https://console.anthropic.com/settings/admin-keys'],
  ['openai', 'OpenAI', 'sk-[A-Za-z0-9]{20,}T3BlbkFJ[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{16,}', a('sk-', 20, '1'), 'https://platform.openai.com/api-keys'],
  ['openrouter', 'OpenRouter', 'sk-or-v1-[A-Za-z0-9]{20,}', a('sk-or-v1-', 32), 'https://openrouter.ai/keys'],
  ['perplexity', 'Perplexity', 'pplx-[a-zA-Z0-9]{48}', a('pplx-', 48), 'https://www.perplexity.ai/settings/api'],
  ['gcp', 'Google', 'AIza[\\w-]{35}', a('AIza', 35), 'https://console.cloud.google.com/apis/credentials'],
  ['aws-access', 'AWS', '(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}', up('AKIA', 16), 'https://console.aws.amazon.com/iam/home#/security_credentials'],
  ['aws-bedrock', 'AWS', 'ABSK[A-Za-z0-9+/]{109,}', a('ABSK', 109), 'https://console.aws.amazon.com/bedrock'],
  ['jwt', 'JWT', 'eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}', () => 'eyJ' + 'a'.repeat(12) + '.eyJ' + 'b'.repeat(12) + '.' + 'c'.repeat(12), 'https://jwt.io'],
  ['digitalocean', 'DigitalOcean', 'dop_v1_[a-f0-9]{64}', hex('dop_v1_', 64), 'https://cloud.digitalocean.com/account/api/tokens'],
  ['digitalocean-oauth', 'DigitalOcean', 'doo_v1_[a-f0-9]{64}', hex('doo_v1_', 64), 'https://cloud.digitalocean.com/account/api/tokens'],
  ['digitalocean-refresh', 'DigitalOcean', 'dor_v1_[a-f0-9]{64}', hex('dor_v1_', 64), 'https://cloud.digitalocean.com/account/api/tokens'],
  ['databricks', 'Databricks', 'dapi[a-f0-9]{32}', hex('dapi', 32), 'https://docs.databricks.com/en/dev-tools/auth/index.html'],
  ['grafana-sa', 'Grafana', 'glsa_[A-Za-z0-9]{32}_[A-Fa-f0-9]{8}', () => 'glsa_' + 'a'.repeat(32) + '_' + 'a'.repeat(8), 'https://grafana.com/docs/grafana/latest/administration/service-accounts/'],
  ['grafana-cloud', 'Grafana', 'glc_[A-Za-z0-9+/]{32,}', a('glc_', 32), 'https://grafana.com'],
  ['sentry-user', 'Sentry', 'sntryu_[a-f0-9]{64}', hex('sntryu_', 64), 'https://sentry.io/settings/account/api/auth-tokens/'],
  ['newrelic-browser', 'New Relic', 'NRJS-[a-f0-9]{19}', hex('NRJS-', 19), 'https://one.newrelic.com'],
  ['newrelic-insert', 'New Relic', 'NRII-[a-z0-9-]{32}', a('NRII-', 32), 'https://one.newrelic.com'],
  ['newrelic-user', 'New Relic', 'NRAK-[a-z0-9]{27}', a('NRAK-', 27), 'https://one.newrelic.com'],
  ['postman', 'Postman', 'PMAK-[a-f0-9]{24}-[a-f0-9]{34}', () => 'PMAK-' + 'a'.repeat(24) + '-' + 'b'.repeat(34), 'https://go.postman.co/settings/me/api-keys'],
  ['pulumi', 'Pulumi', 'pul-[a-f0-9]{40}', hex('pul-', 40), 'https://app.pulumi.com/account/tokens'],
  ['prefect', 'Prefect', 'pnu_[a-zA-Z0-9]{36}', a('pnu_', 36), 'https://app.prefect.cloud'],
  ['readme', 'ReadMe', 'rdme_[a-z0-9]{70}', a('rdme_', 70), 'https://docs.readme.com'],
  ['planetscale', 'PlanetScale', 'pscale_tkn_[\\w=.-]{32,64}', a('pscale_tkn_', 32), 'https://planetscale.com'],
  ['planetscale-oauth', 'PlanetScale', 'pscale_oauth_[\\w=.-]{32,64}', a('pscale_oauth_', 32), 'https://planetscale.com'],
  ['heroku', 'Heroku', 'HRKU-AA[0-9a-zA-Z_-]{58}', a('HRKU-AA', 58), 'https://devcenter.heroku.com/articles/authentication'],
  ['fly', 'Fly.io', 'fo1_[\\w-]{43}', a('fo1_', 43), 'https://fly.io/docs/reference/flyctl/'],
  ['doppler', 'Doppler', 'dp\\.pt\\.[a-z0-9]{43}', a('dp.pt.', 43), 'https://docs.doppler.com'],
  ['duffel', 'Duffel', 'duffel_(?:test|live)_[a-z0-9_\\-=]{43}', a('duffel_test_', 43), 'https://duffel.com/docs'],
  ['easypost', 'EasyPost', 'EZAK[a-z0-9]{54}', a('EZAK', 54), 'https://www.easypost.com'],
  ['easypost-test', 'EasyPost', 'EZTK[a-z0-9]{54}', a('EZTK', 54), 'https://www.easypost.com'],
  ['onepassword', '1Password', 'ops_eyJ[a-zA-Z0-9+/]{250,}={0,3}', a('ops_eyJ', 250), 'https://developer.1password.com'],
  ['adobe', 'Adobe', 'p8e-[a-z0-9]{32}', a('p8e-', 32), 'https://developer.adobe.com'],
  ['age', 'age', 'AGE-SECRET-KEY-1[QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L]{58}', () => 'AGE-SECRET-KEY-1' + 'Q'.repeat(58), 'https://github.com/FiloSottile/age'],
  ['alibaba', 'Alibaba', 'LTAI[a-z0-9]{20}', a('LTAI', 20), 'https://ram.console.aliyun.com'],
  ['artifactory', 'JFrog', 'AKCp[A-Za-z0-9]{69}', a('AKCp', 69), 'https://jfrog.com/help/r/jfrog-platform-administration-documentation'],
  ['artifactory-ref', 'JFrog', 'cmVmd[A-Za-z0-9]{59}', a('cmVmd', 59), 'https://jfrog.com'],
  ['clickhouse', 'ClickHouse', '4b1d[A-Za-z0-9]{38}', a('4b1d', 38), 'https://clickhouse.com/docs'],
  ['clojars', 'Clojars', 'CLOJARS_[a-z0-9]{60}', a('CLOJARS_', 60), 'https://github.com/clojars/clojars-web/wiki/Deploying'],
  ['cloudflare-origin', 'Cloudflare', 'v1\\.0-[a-f0-9]{24}-[a-f0-9]{146}', () => 'v1.0-' + 'a'.repeat(24) + '-' + 'b'.repeat(146), 'https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/'],
  ['dynatrace', 'Dynatrace', 'dt0c01\\.[a-z0-9]{24}\\.[a-z0-9]{64}', () => 'dt0c01.' + 'a'.repeat(24) + '.' + 'b'.repeat(64), 'https://docs.dynatrace.com'],
  ['flutterwave-enc', 'Flutterwave', 'FLWSECK_TEST-[a-h0-9]{12}', hex('FLWSECK_TEST-', 12), 'https://developer.flutterwave.com'],
  ['flutterwave-pub', 'Flutterwave', 'FLWPUBK_TEST-[a-h0-9]{32}-X', () => 'FLWPUBK_TEST-' + 'a'.repeat(32) + '-X', 'https://developer.flutterwave.com'],
  ['flutterwave-secret', 'Flutterwave', 'FLWSECK_TEST-[a-h0-9]{32}-X', () => 'FLWSECK_TEST-' + 'a'.repeat(32) + '-X', 'https://developer.flutterwave.com'],
  ['frameio', 'Frame.io', 'fio-u-[a-z0-9\\-_=]{64}', a('fio-u-', 64), 'https://developer.frame.io'],
  ['infracost', 'Infracost', 'ico-[a-zA-Z0-9]{32}', a('ico-', 32), 'https://www.infracost.io/docs/'],
  ['linear', 'Linear', 'lin_api_[a-z0-9]{40}', a('lin_api_', 40), 'https://linear.app/settings/api'],
  ['notion', 'Notion', 'ntn_[0-9]{11}[A-Za-z0-9]{32}[A-Za-z0-9]{3}', () => 'ntn_' + '1'.repeat(11) + 'a'.repeat(32) + 'bbb', 'https://www.notion.so/my-integrations'],
  ['octopus', 'Octopus', 'API-[A-Z0-9]{26}', up('API-', 26), 'https://octopus.com/docs/octopus-rest-api'],
  ['openshift', 'OpenShift', 'sha256~[\\w-]{43}', a('sha256~', 43), 'https://docs.openshift.com'],
  ['sendinblue', 'Brevo', 'xkeysib-[a-f0-9]{64}-[a-z0-9]{16}', () => 'xkeysib-' + 'a'.repeat(64) + '-' + 'b'.repeat(16), 'https://developers.brevo.com'],
  ['shippo', 'Shippo', 'shippo_(?:live|test)_[a-fA-F0-9]{40}', hex('shippo_live_', 40), 'https://goshippo.com/docs'],
  ['sourcegraph', 'Sourcegraph', 'sgp_(?:[a-fA-F0-9]{16}|local)_[a-fA-F0-9]{40}', () => 'sgp_local_' + 'a'.repeat(40), 'https://sourcegraph.com/docs'],
  ['square', 'Square', 'sq0atp-[\\w-]{22,60}', a('sq0atp-', 22), 'https://developer.squareup.com'],
  ['twilio', 'Twilio', 'SK[0-9a-fA-F]{32}', hex('SK', 32), 'https://www.twilio.com/docs/iam/api-keys'],
  ['vault', 'Vault', 'hvs\\.[\\w-]{90,120}', a('hvs.', 90), 'https://developer.hashicorp.com/vault/docs/concepts/tokens'],
  ['vault-batch', 'Vault', 'hvb\\.[\\w-]{138,}', a('hvb.', 138), 'https://developer.hashicorp.com/vault/docs/concepts/tokens'],
  ['yandex', 'Yandex', 'AQVN[A-Za-z0-9_\\-]{35,38}', a('AQVN', 35), 'https://yandex.cloud/en/docs'],
  ['yandex-aws', 'Yandex', 'YC[a-zA-Z0-9_\\-]{38}', a('YC', 38), 'https://yandex.cloud/en/docs'],
  ['airtable', 'Airtable', 'pat[A-Za-z0-9]{14}\\.[a-f0-9]{64}', () => 'pat' + 'a'.repeat(14) + '.' + 'b'.repeat(64), 'https://airtable.com/create/tokens'],
  ['defined', 'Defined Networking', 'dnkey-[a-z0-9=_-]{26}-[a-z0-9=_-]{52}', () => 'dnkey-' + 'a'.repeat(26) + '-' + 'b'.repeat(52), 'https://defined.net'],
  ['dropbox-short', 'Dropbox', 'sl\\.[a-z0-9\\-=_]{135}', a('sl.', 135), 'https://www.dropbox.com/developers'],
  ['intra42', '42', 's-s4t2(?:ud|af)-[a-f0-9]{64}', () => 's-s4t2ud-' + 'a'.repeat(64), 'https://api.intra.42.fr'],
  ['maxmind', 'MaxMind', '[A-Za-z0-9]{6}_[A-Za-z0-9]{29}_mmk', () => 'a'.repeat(6) + '_' + 'b'.repeat(29) + '_mmk', 'https://www.maxmind.com'],
  ['settlemint-app', 'SettleMint', 'sm_aat_[a-zA-Z0-9]{16}', a('sm_aat_', 16), 'https://console.settlemint.com'],
  ['settlemint-pat', 'SettleMint', 'sm_pat_[a-zA-Z0-9]{16}', a('sm_pat_', 16), 'https://console.settlemint.com'],
  ['settlemint-sat', 'SettleMint', 'sm_sat_[a-zA-Z0-9]{16}', a('sm_sat_', 16), 'https://console.settlemint.com'],
  ['scalingo', 'Scalingo', 'tk-us-[\\w-]{48}', a('tk-us-', 48), 'https://doc.scalingo.com'],
  ['typeform', 'Typeform', 'tfp_[a-z0-9\\-_.=]{59}', a('tfp_', 59), 'https://www.typeform.com/developers/'],
  ['harness', 'Harness', '(?:pat|sat)\\.[a-zA-Z0-9_-]{22}\\.[a-zA-Z0-9]{24}\\.[a-zA-Z0-9]{20}', () => 'pat.' + 'a'.repeat(22) + '.' + 'b'.repeat(24) + '.' + 'c'.repeat(20), 'https://developer.harness.io'],
  ['hashicorp-tf', 'HCP Terraform', '[a-z0-9]{14}\\.atlasv1\\.[a-z0-9\\-_=]{60,70}', () => 'a'.repeat(14) + '.atlasv1.' + 'b'.repeat(60), 'https://developer.hashicorp.com/terraform/cloud-docs'],
  ['grafana-jwt', 'Grafana', 'eyJrIjoi[A-Za-z0-9]{70,}', a('eyJrIjoi', 70), 'https://grafana.com'],
  ['slack-legacy', 'Slack', 'xox[ar]-(?:[0-9]-)?[0-9a-zA-Z]{8,48}', () => 'xoxa-' + 'a'.repeat(16), 'https://api.slack.com'],
  ['slack-config', 'Slack', 'xoxe-[0-9]-[A-Z0-9]{146}', () => 'xoxe-1-' + 'A'.repeat(146), 'https://api.slack.com'],
  ['gitlab-session', 'GitLab', '_gitlab_session=[0-9a-z]{32}', a('_gitlab_session=', 32), 'https://gitlab.com'],
  ['microsoft-teams', 'Microsoft Teams', 'webhook\\.office\\.com/webhookb2/[a-z0-9]{8}-', () => 'webhook.office.com/webhookb2/' + 'a'.repeat(8) + '-', 'https://learn.microsoft.com/microsoftteams/platform/webhooks-and-connectors/what-are-webhooks-and-connectors'],
  ['stripe-restricted', 'Stripe', 'rk_(?:test|live)_[a-zA-Z0-9]{10,}', a('rk_live_', 16), 'https://dashboard.stripe.com/apikeys'],
  ['github-pat-loose', 'GitHub', 'gh[pousr]_[A-Za-z0-9_]{15,}', a('ghp_', 20), 'https://github.com/settings/tokens']
].map(([id, provider, source, sample, rotate]) => ({id, provider, source, sample, rotate}));

export const URL_SCHEMES = ['postgres', 'postgresql', 'mysql', 'mongodb', 'mongodb\\+srv', 'redis', 'rediss', 'amqp', 'amqps', 'ftp', 'ftps', 'http', 'https'];

export function sampleFor(rule) { return rule.sample(); }

export function redactTokens(value) {
  let out = value;
  for (const rule of TOKEN_RULES) out = out.replace(new RegExp(rule.source, 'g'), '[REDACTED_TOKEN]');
  return out;
}

export function tokenHit(value) {
  for (const rule of TOKEN_RULES) if (new RegExp(rule.source).test(value)) return rule.id;
  return null;
}
