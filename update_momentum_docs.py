from pathlib import Path
from datetime import datetime
import shutil

ROOT = Path(r"C:\Users\123\Desktop\MOMENTUM")
DOCS = ROOT / "docs"

targets = [
    ROOT / "README.md",
    DOCS / "MASTER-SPEC.md",
    DOCS / "ANDROID-ENVIRONMENT-SERVER-REQUIREMENTS.md",
]

for path in targets:
    if not path.is_file():
        raise SystemExit(f"Не найден файл: {path}")

def read_text(path):
    # Preserve the existing file encoding where possible.
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "cp1251"):
        try:
            return raw.decode(enc), enc
        except UnicodeDecodeError:
            pass
    raise SystemExit(f"Не удалось определить кодировку: {path}")

contents = {}
encodings = {}
for p in targets:
    contents[p], encodings[p] = read_text(p)

# README: replace the obsolete WhatsApp Web / separate Edge-Chrome windows section.
readme = contents[targets[0]]
old_start = "## WhatsApp Web в настольном MOMENTUM"
old_end = "## Translation"
if old_start not in readme or old_end not in readme:
    raise SystemExit("README.md: не найден ожидаемый раздел WhatsApp Web или следующий раздел Translation. Ничего не изменено.")
start = readme.index(old_start)
end = readme.index(old_end, start)
new_section = """## WhatsApp и Android-среды в MOMENTUM

WhatsApp Web и отдельные окна Edge/Chrome не являются способом интеграции WhatsApp в MOMENTUM и не должны использоваться в реализации.

Целевой сценарий: оператор открывает раздел общения внутри единого интерфейса MOMENTUM и управляет собственными независимыми аккаунтами WhatsApp. На одного оператора предусмотрено не менее четырёх независимых аккаунтов с отдельными авторизациями, сессиями и данными. Переключение между аккаунтами выполняется внутри MOMENTUM.

Для удалённого запуска оригинального Android-приложения рассматривается отдельная серверная Android-среда с защищённым экраном внутри MOMENTUM. Пользователь самостоятельно устанавливает приложение и выполняет авторизацию непосредственно в этой среде. MOMENTUM не должен собирать коды подтверждения, перехватывать SMS/звонки, записывать экран или автоматизировать регистрацию и отправку сообщений.

Технический способ размещения нескольких независимых аккаунтов, совместимость оригинального приложения с выбранной Android-средой и условия использования должны быть проверены на отдельном тестовом пилоте. До такой проверки это требование проекта, а не готовая или подтверждённая функция.

Каждая среда и каждый аккаунт должны быть доступны только своему оператору и в пределах его организации. Администратор организации не получает доступ к содержимому личной Android-среды оператора без отдельно утверждённого механизма разрешений.

---

"""
readme = readme[:start] + new_section + readme[end:]
contents[targets[0]] = readme

# MASTER-SPEC: replace WhatsApp section, preserving all other sections.
master = contents[targets[1]]
old_start = "# 7. WHATSAPP"
old_end = "# 8. CONTACT MODEL"
if old_start not in master or old_end not in master:
    raise SystemExit("MASTER-SPEC.md: не найден ожидаемый раздел 7 или следующий раздел 8. Ничего не изменено.")
start = master.index(old_start)
end = master.index(old_end, start)
new_section = """# 7. WHATSAPP AND ANDROID ENVIRONMENTS

## 7.1 Product requirements

Each operator Workspace must support at least four independent original WhatsApp accounts. Additional accounts may be added when supported by the approved architecture and resource limits.

The operator works through the unified MOMENTUM interface. WhatsApp Web and separate Edge/Chrome windows or browser profiles are explicitly excluded as the WhatsApp integration approach.

Each account must keep its own authorization/session and account context. Contacts, conversations, events and other data must retain the originating account ID and must not be merged accidentally. The operator must be able to switch between their authorized accounts within MOMENTUM.

## 7.2 Android application environment

The current candidate architecture is a server-hosted Android environment controlled through a protected remote screen embedded in the MOMENTUM interface. The operator manually installs the original Android application and completes sign-in inside that environment.

The design must not assume that one Android environment automatically equals one WhatsApp account, or that four accounts can safely share one environment. The mapping between Workspace, Android environments and WhatsApp accounts must be explicitly designed and verified in a test pilot before implementation is declared ready.

The following are requirements, not currently implemented or verified capabilities:
- create, open, stop and restart an operator-owned Android environment;
- preserve its application data and sessions on persistent storage;
- show the protected remote screen inside MOMENTUM;
- enforce ownership and organization boundaries on every server request;
- provide a safe, explicit deletion flow with a recovery period defined separately.

## 7.3 Authorization and safety boundaries

The operator manually enters their own phone number and verification code inside the original Android application. MOMENTUM must not request these values in its own forms, store them in its database or logs, intercept SMS or calls, record screen content or keyboard input, or automate registration, sign-in or message sending.

Before a pilot, verify compatibility of the original application with the selected Android image and review the applicable service terms. No compatibility or permission is assumed in advance.

MOMENTUM must not implement account cloning, anti-ban or anti-fraud bypass, rate-limit bypass, mass registration or restriction evasion.

## 7.4 Isolation

Every Android environment must be bound to the appropriate organization, Workspace and owner. Server-side authorization must be checked for every operation and remote-screen session.

An operator may access only their own environments and accounts. An organization administrator may manage organization membership and technical environment status but does not automatically receive the operator's screen, files, application content or credentials. MASTER may administer technical resources without receiving relationship content.

## 7.5 Implementation status

The Android environment manager, remote-screen streaming and server deployment are not implemented merely because these requirements are documented. They must be built and verified separately. A successful desktop build does not prove that WhatsApp integration works.

---

"""
master = master[:start] + new_section + master[end:]
contents[targets[1]] = master

# Android requirements: add explicit exclusion and account mapping clarification.
android = contents[targets[2]]
anchor = "## Цель"
if anchor not in android:
    raise SystemExit("ANDROID-ENVIRONMENT-SERVER-REQUIREMENTS.md: не найден раздел «Цель». Ничего не изменено.")
addition = """## Обязательные ограничения интеграции WhatsApp

- WhatsApp Web полностью исключён: не открывать `web.whatsapp.com` и не использовать отдельные окна Edge/Chrome или браузерные профили как способ работы с WhatsApp.
- Целевой интерфейс оператора — единое окно MOMENTUM с защищённым удалённым экраном оригинального Android-приложения.
- На одного оператора требуется не менее четырёх независимых аккаунтов WhatsApp с раздельными авторизациями и сессиями.
- Не считать заранее, что один аккаунт равен одной Android-среде или что несколько аккаунтов можно безопасно разместить в одной среде. Это решение необходимо спроектировать и подтвердить тестовым пилотом.
- Пользователь самостоятельно устанавливает приложение и вводит свои данные непосредственно в приложении внутри принадлежащей ему среды. MOMENTUM не автоматизирует регистрацию, получение/ввод кодов подтверждения или отправку сообщений.
- Совместимость оригинального приложения с выбранным Android-образом и допустимость выбранной схемы использования должны быть подтверждены до производственного запуска.

"""
if "## Обязательные ограничения интеграции WhatsApp" not in android:
    pos = android.index(anchor) + len(anchor)
    android = android[:pos] + "\n\n" + addition + android[pos:]
contents[targets[2]] = android

# Validate the exact obsolete README section is gone and all target content is present.
if "WhatsApp Web в настольном MOMENTUM" in contents[targets[0]]:
    raise SystemExit("Проверка не пройдена: старый раздел WhatsApp Web всё ещё присутствует.")
if "WhatsApp Web полностью исключён" not in contents[targets[2]]:
    raise SystemExit("Проверка не пройдена: ограничение WhatsApp Web отсутствует в Android-документе.")
if "at least four independent original WhatsApp accounts" not in contents[targets[1]]:
    raise SystemExit("Проверка не пройдена: требования к четырём аккаунтам отсутствуют в MASTER-SPEC.")

# Back up all three documents before writing any of them.
stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup_dir = DOCS / f"backup-before-whatsapp-docs-update-{stamp}"
backup_dir.mkdir(parents=True, exist_ok=False)
for p in targets:
    shutil.copy2(p, backup_dir / p.name)

# Write only the three approved documentation files.
for p in targets:
    enc = encodings[p]
    data = contents[p]
    if enc == "utf-8-sig":
        p.write_bytes(data.encode("utf-8-sig"))
    else:
        p.write_bytes(data.encode(enc))

print("Готово. Изменены только три согласованных документа:")
for p in targets:
    print(f" - {p}")
print(f"Резервные копии исходных файлов: {backup_dir}")
print("Код, настройки приложения и остальные файлы не изменялись.")
