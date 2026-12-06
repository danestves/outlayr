import ExpoModulesCore
import ObjectiveC.runtime
import UIKit

private var titleMenuOwnerKey: UInt8 = 0

public class TitleMenuModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TitleMenu")

    View(TitleMenuView.self) {
      Events("onPressAction")

      Prop("actions") { (view: TitleMenuView, actions: [TitleMenuAction]) in
        view.apply(actions)
      }
    }
  }
}

struct TitleMenuAction: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var image: String?
  @Field var state: String?
  @Field var displayInline: Bool = false
  @Field var subactions: [TitleMenuAction] = []

  init() {}

  var eventId: String {
    id.isEmpty ? title : id
  }
}

@MainActor
private final class TitleMenuOwner {
  weak var view: TitleMenuView?

  init(view: TitleMenuView) {
    self.view = view
  }
}

/// Zero-size view that turns the screen's navigation title into a menu.
public final class TitleMenuView: ExpoView {
  let onPressAction = EventDispatcher()

  private var actions: [TitleMenuAction] = []
  private var actionsSignature = ""
  private weak var hostItem: UINavigationItem?

  func apply(_ next: [TitleMenuAction]) {
    let signature = signature(of: next)
    let changed = signature != actionsSignature
    actions = next
    actionsSignature = signature
    // Reinstalling a provider on every render would rebuild the title while its menu is open.
    if changed {
      installProvider()
    }
  }

  public override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      clearProvider()
    } else {
      installProvider()
    }
  }

  public override func willMove(toWindow newWindow: UIWindow?) {
    super.willMove(toWindow: newWindow)
    if newWindow == nil {
      clearProvider()
    }
  }

  public override func removeFromSuperview() {
    clearProvider()
    super.removeFromSuperview()
  }

  // MARK: - Navigation item

  private func installProvider() {
    guard window != nil, let controller = nearestViewController() else {
      return
    }
    let item = controller.navigationItem
    clearProvider()
    hostItem = item
    objc_setAssociatedObject(
      item,
      &titleMenuOwnerKey,
      TitleMenuOwner(view: self),
      .OBJC_ASSOCIATION_RETAIN_NONATOMIC
    )
    item.titleMenuProvider = { [weak self] _ in
      self?.makeMenu()
    }
  }

  /// Another screen may have taken the item over, so only clear a provider this view still owns.
  private func clearProvider() {
    guard let item = hostItem else {
      return
    }
    if let owner = objc_getAssociatedObject(item, &titleMenuOwnerKey) as? TitleMenuOwner, owner.view === self {
      item.titleMenuProvider = nil
      objc_setAssociatedObject(item, &titleMenuOwnerKey, nil, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    }
    hostItem = nil
  }

  private func nearestViewController() -> UIViewController? {
    var responder: UIResponder? = self
    while let current = responder {
      if let controller = current as? UIViewController {
        return controller
      }
      responder = current.next
    }
    return nil
  }

  // MARK: - Menu

  private func makeMenu() -> UIMenu? {
    guard !actions.isEmpty else {
      return nil
    }
    return UIMenu(title: "", children: actions.map(makeElement))
  }

  private func makeElement(_ action: TitleMenuAction) -> UIMenuElement {
    if !action.subactions.isEmpty {
      let children = action.subactions.map(makeElement)
      if action.displayInline {
        return UIMenu(title: action.title, options: .displayInline, children: children)
      }
      return UIMenu(title: action.title, image: symbol(action.image), children: children)
    }
    return UIAction(
      title: action.title,
      image: symbol(action.image),
      state: action.state == "on" ? .on : .off
    ) { [weak self] _ in
      self?.onPressAction(["event": action.eventId])
    }
  }

  private func symbol(_ name: String?) -> UIImage? {
    guard let name, !name.isEmpty else {
      return nil
    }
    return UIImage(systemName: name)
  }

  private func signature(of actions: [TitleMenuAction]) -> String {
    actions
      .map { action in
        let fields = [action.id, action.title, action.image ?? "", action.state ?? "", action.displayInline ? "1" : "0"]
        return fields.joined(separator: "\u{1F}") + signature(of: action.subactions)
      }
      .joined(separator: "\u{1E}")
  }
}
