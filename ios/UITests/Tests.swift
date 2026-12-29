import XCTest

final class Tests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "app.bookwormguide")
    let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() { continueAfterFailure = false }

    func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }
    func button(_ start: String, wait: TimeInterval = 20) -> XCUIElement? {
        // A button that stays pressed counts as a switch here
        let kinds = NSPredicate(format: "label BEGINSWITH %@ AND (elementType == %d OR elementType == %d)", start, XCUIElement.ElementType.button.rawValue, XCUIElement.ElementType.switch.rawValue)
        let b = app.webViews.descendants(matching: .any).matching(kinds).firstMatch
        if b.waitForExistence(timeout: wait) { return b }
        shot("missing " + start); XCTFail("No button: \(start)\n\(app.debugDescription)"); return nil
    }
    func tap(_ start: String, wait: TimeInterval = 20) { button(start, wait: wait)?.tap() }
    func text(_ part: String, wait: TimeInterval = 20) {
        let t = app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
        if !t.waitForExistence(timeout: wait) { shot("missing " + part); XCTFail("No text: \(part)\n\(app.debugDescription)") }
    }

    /// Apple asks for both pages to be reachable from inside the app
    func opensWebsite(_ name: String) {
        let link = app.webViews.links.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
        guard link.waitForExistence(timeout: 20) else { shot("missing " + name); XCTFail("No link: \(name)\n\(app.debugDescription)"); return }
        for _ in 0..<8 where !link.isHittable { app.swipeUp() }
        shot(name); link.tap()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 60), "\(name) did not open the browser")
        sleep(5); shot(name + ", in the browser"); app.activate()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20))
    }

    /// A new reader gets from the welcome screen to their first suggestions
    func testOnboarding() {
        app.launch()
        text("Your next read", wait: 120); shot("1 welcome"); tap("Get started")
        tap("Fantasy"); tap("Romantasy"); tap("Romance"); shot("2 genres"); tap("Continue")
        tap("Skip"); sleep(2); shot("3 top 100"); tap("I haven")
        text("nudge you then"); shot("4 reminders"); tap("Skip")
        text("Your first match"); sleep(4); shot("5 first match")
        tap("Search any book"); sleep(3); shot("6 search"); tap("Already read"); tap("Done")
        text("Your first match")
        tap("Settings")
        for page in ["Open help and contact", "Open privacy policy"] { opensWebsite(page) }
    }

    /// Runs on an app whose saved copy was put in place beforehand, with a reminder due in a few minutes
    func testReminderArrives() {
        // The first look at the home screen can take minutes on a slow machine. It's taken here, where nothing is waiting on it.
        let slow = XCTExpectedFailure.Options(); slow.isStrict = false
        continueAfterFailure = true
        XCTExpectFailure("The home screen was slow to answer", options: slow) { _ = phone.buttons["Allow"].exists }
        continueAfterFailure = false
        app.launch()
        text("The Bookworm Guide", wait: 120); sleep(4); shot("1 home from saved copy")
        app.swipeUp(); app.swipeUp(); sleep(1)
        // The tiles are buttons, so their names are not text of their own. The last row has to be in reach above the tabs.
        guard let last = button("Want to read 1 book"), let tabs = button("Library") else { return }
        XCTAssertLessThan(last.frame.maxY, tabs.frame.minY, "The last tiles are behind the tabs"); shot("1 home scrolled")
        tap("Settings"); shot("2 settings"); tap("Reading reminders")
        sleep(3); shot("3 permission")
        let allow = phone.buttons["Allow"]
        XCTAssertTrue(allow.waitForExistence(timeout: 60), "iPhone never asked about notifications"); allow.tap()
        sleep(3); shot("4 reminders on")
        XCUIDevice.shared.press(.home)
        let note = phone.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Circe")).firstMatch
        let came = note.waitForExistence(timeout: 600); shot("5 reminder")
        XCTAssertTrue(came, "The reminder did not arrive")
        note.tap()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20)); text("Circe"); shot("6 book opened from reminder")
    }
}
