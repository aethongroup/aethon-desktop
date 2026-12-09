import com.aethon.stash.Plan;
import com.yausername.youtubedl_android.mapper.VideoInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.File;
import java.util.List;
public class PlanReal {
    public static void main(String[] a) throws Exception {
        VideoInfo info = new ObjectMapper().readValue(new File(a[0]), VideoInfo.class);
        List<Plan.Option> opts = Plan.options(info);
        System.out.println("title=" + info.getTitle() + " rows=" + opts.size());
        for (Plan.Option o : opts) System.out.println("  " + o.tag + " ext=" + o.container + " ~" + (o.approxBytes/1048576) + "MB expr=" + o.format);
    }
}
